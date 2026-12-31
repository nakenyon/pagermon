// Single source of truth for the version - previously this string was hardcoded
// here and duplicated in package.json, and the two had drifted apart from each
// other and from the actual release tags. Rendered in the footer via
// res.locals.version.
var version = require('./package.json').version;

var debug = require('debug')('pagermon:server');
var io = require('@pm2/io').init({
    http          : true, // HTTP routes logging (default: true)
    ignore_routes : [/socket\.io/, /notFound/], // Ignore http routes with this pattern (Default: [])
    errors        : true, // Exceptions logging (default: true)
    custom_probes : true, // Auto expose JS Loop Latency and HTTP req/s as custom metrics
    network       : true, // Network monitoring at the application level
    ports         : true,  // Shows which ports your app is listening on (default: false)
    transactions  : true
});
var http = require('http');
var compression = require('compression');
var express = require('express');
var path = require('path');
var favicon = require('serve-favicon');
var logger = require('./log');
var cookieParser = require('cookie-parser');
var bodyParser = require('body-parser');
var fs = require('fs');
var session = require('express-session');
var request = require('request');
var SQLiteStore = require('connect-sqlite3')(session);
var flash    = require('connect-flash');



process.on('SIGINT', function() {
    console.log( "\nGracefully shutting down from SIGINT (Ctrl-C)" );
    process.exit(1);
});

// create config file if it does not exist, and set defaults
var conf_defaults = require('./config/default.json');
var confFile = './config/config.json';
if( ! fs.existsSync(confFile) ) {
    // Not the defaults verbatim: they are public, so each install gets its own
    // sessionSecret and API keys - see lib/firstboot.js.
    fs.writeFileSync( confFile, JSON.stringify(require('./lib/firstboot').freshConfig(conf_defaults),null, 2) );
}
// load the config file
var nconf = require('nconf');
    nconf.file({file: confFile});
    nconf.load();

// Default theme; people can pick their own, see lib/appearance.js
var theme = nconf.get('global:theme')
// set the theme if none found, for backwards compatibility
if (!theme) {
  nconf.set('global:theme', "default");
  nconf.save();
}

var dbtype = nconf.get('database:type');
// Set the database port if none found, for backwards compatibility
if (dbtype == 'pg' || dbtype == 'mysql' || dbtype == 'mssql') {
	if (!nconf.get('database:port')){
		nconf.set('database:port', 3306);
		nconf.save();
	}
}

//Enable Azure Monitoring if enabled
var azureEnable = nconf.get('monitoring:azureEnable')
var azureKey = nconf.get('monitoring:azureKey')
if (azureEnable) {
  logger.main.debug('Starting Azure Application Insights')
  const appInsights = require('applicationinsights');
  appInsights.setup(azureKey)
             .setAutoDependencyCorrelation(true)
             .setAutoCollectRequests(true)
             .setAutoCollectPerformance(true)
             .setAutoCollectExceptions(true)
             .setAutoCollectDependencies(true)
             .setAutoCollectConsole(true)
             .setUseDiskRetryCaching(true)
             .start();
}

checkForDbDriver(nconf.get('database:type'));

var dbinit = require('./db');
var databaseReady = dbinit.init();
var db = require('./knex/knex.js');

var passport = require('./auth/local');

// routes
var index = require('./routes/index');
var admin = require('./routes/admin');
var api = require('./routes/api');
var auth = require('./routes/auth');

var port = normalizePort(process.env.PORT || '3000');
var app = express();
var appearance = require('./lib/appearance');
    app.locals.databaseReady = Promise.resolve(databaseReady);
    app.set('port', port);
    // view engine setup
    app.set('view engine', 'ejs');
    app.set('trust proxy', 'loopback, linklocal, uniquelocal');



var server = http.createServer(app);
var io = require('socket.io').listen(server);
    server.listen(port);
    server.on('error', onError);
    server.on('listening', onListening);
    //Set connection timeout to prevent long running queries failing on large databases - mostly capacode refresh on MySQL
    server.on('connection', function(connection) {
      connection.setTimeout(600 * 1000);
    });
    //Lets set setMaxListeners to a decent number - not to high to allow the memory leak warking to still trigger
    io.sockets.setMaxListeners(20);
io.sockets.on('connection', function (socket) {
    socket.removeAllListeners();
    debug('client connect to normal socket');
//    socket.on('echo', function (data) {
//        io.sockets.emit('message', data);
//        console.log('message', data);
//    });
});
//Admin Socket
var adminio = io.of('/adminio');
adminio.on('connection', function (socket) {
    socket.removeAllListeners();
    debug('client connect to admin socket');
//    adminio.on('echo', function (data) {
//        adminio.emit('message', data);
//        console.log('message', data);
//    });
});

app.use(favicon(path.join(appearance.THEMES_DIR, appearance.defaultTheme(), 'public', 'favicon.ico')));
// Before anything that can fail, so error pages use the visitor's theme too.
app.use(appearance.middleware);

// set socket.io to be shared across all modules
app.use(function(req,res,next){
    req.io = io;
    next();
});

// session secret is controlled by config
var secret = nconf.get('global:sessionSecret');
// compress all responses
app.use(compression());
app.use(require("morgan")("combined", { "stream": logger.http.stream }));
app.use(bodyParser.json({
  limit: '1mb',
}));       // to support JSON-encoded bodies
app.use(bodyParser.urlencoded({     
  extended: true,
  limit: '1mb',
})); // to support URL-encoded bodies
app.use(cookieParser());

// connect-sqlite3 requires an already-open db connection; without it
// `new SQLiteStore` throws synchronously on the first request.
var sessionStoreOptions = {};
if (dbtype === 'sqlite3') {
    var sqlite3 = require('sqlite3');
    sessionStoreOptions.db = new sqlite3.Database(nconf.get('database:file'));
}

var cookieoptions = require('./lib/cookieoptions');

var sessSet = {
    cookie: {
        maxAge: 7 * 24 * 60 * 60 * 1000, // 1 week
        httpOnly: true,
        // Blocks a cross-site POST from carrying the session cookie at all. See
        // lib/cookieoptions.js for why `secure` is derived rather than fixed.
        sameSite: 'lax',
        secure: cookieoptions.secure(nconf)
    },
    store: new SQLiteStore(sessionStoreOptions),
    // Was `true`, which wrote a session row for every anonymous request - the
    // store grew with crawler traffic and each row was a cookie nobody used.
    saveUninitialized: false,
    // Was the string 'true', which is truthy, so resave has silently been on
    // since this was written: every request rewrote its session row.
    resave: false,
    secret: secret
}

// HOSTNAME may be a full URL (as used for the Discord embed link - see
// plugins/Discord.js) rather than a bare domain; a cookie domain can't
// contain a scheme, so strip one off if present.
if (process.env.HOSTNAME && process.env.USE_COOKIE_HOST)
    sessSet.cookie.domain = '.' + process.env.HOSTNAME.replace(/^https?:\/\//i, '');

app.use(session(sessSet));
app.use(passport.initialize());
app.use(passport.session()); // persistent login sessions
// Must run after passport.session() so req.user is populated: this drops any
// session issued before the account's last password change.
app.use(require('./middleware/sessionversion').check);
app.use(appearance.accountMiddleware);
app.use(flash());
app.use(appearance.staticFiles);
// Fallback for assets that are identical across every theme (auth.main.js and the
// auth partials). Mounted after the theme so a theme file still wins when present -
// a theme only needs to ship the files it actually restyles.
app.use(express.static(path.join(__dirname,'themes','_shared', 'public')));
app.use('/node_modules', express.static(path.join(__dirname, 'node_modules')));
app.use(function(req, res, next) {
  res.locals.version = version;
  res.locals.whatsNew = require('./lib/whatsnew').forRequest(req);
  res.locals.clientBanner = require('./lib/clientstatus').canSeeBanner(req, nconf);
  res.locals.loglevel = nconf.get('global:loglevel') || 'info';
  // Announcement banner - set here rather than in routes/index.js so the
  // login page (/auth) and admin pages pick it up too
  res.locals.bannerEnable = nconf.get('global:bannerEnable');
  // Configs saved before this setting existed have no key; keep showing it there.
  res.locals.bannerOnLogin = nconf.get('global:bannerOnLogin') !== false;
  res.locals.bannerSeverity = nconf.get('global:bannerSeverity');
  res.locals.bannerContent = nconf.get('global:bannerContent');
  // Whether to offer the "Forgot your password?" link. Set here for the same
  // reason as the banner - the login page is rendered by routes/auth.js, which
  // does not go through routes/index.js. The link is hidden unless self-service
  // reset is both switched on and actually able to send mail.
  res.locals.passwordReset = require('./lib/passwordreset').isEnabled(nconf);
  next();
});
// After the static files, so the page it sends people to still has its styles.
app.use(require('./middleware/mustchangepassword').check);


app.use('/', index);
app.use('/admin', admin);
app.use('/post', api);
app.use('/api', api);
app.use('/auth', auth);


// catch 404 and forward to error handler
app.use(function(req, res, next) {
  var err = new Error('Not Found');
  err.status = 404;
  next(err);
});

// error handler
app.use(function(err, req, res, next) {
  var title = nconf.get('global:monitorName') || 'PagerMon';
  // set locals, only providing error in development
  res.locals.message = err.message;
  res.locals.error = req.app.get('env') === 'development' ? err : {};
  // Everything the header, menu and footer read has to be set here too. An
  // error raised early - a malformed request body, a CSRF rejection - skips the
  // middleware and routers that normally set these, and a template that hits an
  // undefined local throws, leaving Express to send a bare "<pre>Bad Request</pre>".
  // test/errorpage.test.js renders every theme with only these locals.
  res.locals.version = version;
  res.locals.faKey = nconf.get('global:faKey');
  res.locals.gaEnable = nconf.get('monitoring:gaEnable');
  res.locals.gaTrackingCode = nconf.get('monitoring:gaTrackingCode');
  res.locals.monitorName = nconf.get("global:monitorName");
  res.locals.register = nconf.get('auth:registration');
  // The menu reads user.role and user.username whenever login is true, so the
  // two must agree.
  res.locals.user = req.user || false;
  res.locals.login = !!(req.user && typeof req.isAuthenticated === 'function' && req.isAuthenticated());

  // render the error page
  res.status(err.status || 500);
  res.render('global/error', { title: title }, function(renderErr, html) {
    if (!renderErr) return res.send(html);
    // Log it - until now a broken error page failed silently.
    logger.main.error('Error page failed to render: ' + renderErr.message);
    res.type('text/plain').send(String(err.status || 500) + ' ' + (err.message || 'Error'));
  });
});

// Add cronjob to automatically refresh aliases
var dbtype = nconf.get('database:type')
if (dbtype == 'mysql') {
  const cronvalidate = require('cron-validator');
  // Get CRON from config
  var cronartime = nconf.get('database:aliasRefreshInterval');
  //If value is falsy (undefined, empty, null etc), set as default
  if (!cronartime){cronartime = "0 5,35 * * * *";}
  //Check value isn't garbage, if it is set to default
  if (!cronvalidate.isValidCron(cronartime,{ seconds: true })) {
    logger.main.warn('CRON: Invalid CRON configuration in config file. Defaulting to: "0 5,35 * * * *" ')
    cronartime = "0 5,35 * * * *";
  } 
  var aliasRefreshJob = require('cron').CronJob;
  new aliasRefreshJob(cronartime, function() {
    var refreshRequired = nconf.get('database:aliasRefreshRequired')
    logger.main.debug('CRON: Running Cronjob AliasRefresh')
    if (refreshRequired == 1) {
      console.time('updateMap');
      logger.main.info('CRON: Alias Refresh required, running.')
      // Shared with POST /api/capcodeRefresh. This was a second, divergent copy
      // of the same UPDATE; the system predicate it now carries has to apply
      // here too, or the cron undoes the scoping the API route enforces.
      require('./lib/aliasrefresh')()
      .then((result) => {
          console.timeEnd('updateMap');
          nconf.set('database:aliasRefreshRequired', 0);
          nconf.save();
          logger.main.info('CRON: Alias Refresh Successful')
      })
      .catch((err) => {
        logger.main.error('CRON: Error refreshing aliases' + err); 
        console.timeEnd('updateMap'); 
      })
    } else {
      logger.main.debug('CRON: Alias Refresh not Required, Skipping.')
    }
  }, null, true);
}

// Message rotation: hourly retention purge, gated on messages:rotationEnabled.
// Config is read at tick time inside the job, so enabling/disabling in the
// admin settings UI takes effect without a restart. Skipped entirely under
// test - the suite drives cron/messageRotation.js directly.
if (process.env.NODE_ENV !== 'test') {
  require('./cron/messageRotation').schedule(db, nconf);
  // Same rationale: drops spent and expired password-reset / email-change tokens.
  require('./cron/tokenCleanup').schedule(db);
  // Loud at every start until fixed: existing configs are never rewritten.
  var firstboot = require('./lib/firstboot');
  firstboot.warnings(nconf.get(), conf_defaults).forEach(function (w) { logger.main.warn('SECURITY: ' + w); });
  Promise.resolve(databaseReady).then(function (ready) {
    if (!ready) return;
    return firstboot.checkUsers(db, conf_defaults).then(function (ws) {
      ws.forEach(function (w) { logger.main.warn('SECURITY: ' + w); });
    });
  }).catch(function (err) {
    logger.main.error('Default-credential check failed: ' + err.message);
  });
  Promise.resolve(databaseReady).then(function (ready) {
    if (!ready) throw new Error('Database initialization failed');
    return require('./cron/readerHealth').schedule(nconf);
  }).catch(function () {
    logger.main.error('Reader health could not start; check database migration and config write permissions.');
    require('./lib/readerhealth').instance().reportError();
  });
}

//Disable all logging for tests
if(process.env.NODE_ENV === 'test') { 
  logger.main.silent = true
  logger.auth.silent = true
  logger.db.silent = true
  logger.http.silent = true
}

module.exports = app;

function normalizePort(val) {
  var port = parseInt(val, 10);

  if (isNaN(port)) {
    // named pipe
    return val;
  }

  if (port >= 0) {
    // port number
    return port;
  }

  return false;
}

function onError(error) {
  if (error.syscall !== 'listen') {
    throw error;
  }

  var bind = typeof port === 'string'
    ? 'Pipe ' + port
    : 'Port ' + port;

  // handle specific listen errors with friendly messages
  switch (error.code) {
    case 'EACCES':
      console.error(bind + ' requires elevated privileges');
      process.exit(1);
      break;
    case 'EADDRINUSE':
      console.error(bind + ' is already in use');
      process.exit(1);
      break;
    default:
      throw error;
  }
}

function checkForDbDriver(driver) {
  switch (driver) {
    /* eslint-disable import/no-extraneous-dependencies, global-require */
    case 'sqlite3': {
      try {
        require('sqlite3');
      } catch (e) {
        logger.main.error(`Selected database type is sqlite3, but npm package sqlite3 was not installed.`);
        logger.main.error(
          `Please run npm i sqlite3 to install or refer to https://www.npmjs.com/package/sqlite3 for reference`
        );
        process.exit(1);
      }
      break;
    }
    case 'mysql': {
      try {
        require('knex');
      } catch (e) {
        logger.main.error(`Selected database type is mysql, but npm package knex was not installed.`);
        logger.main.error(
          `Please run npm i knex to install or refer to https://www.npmjs.com/package/knex for reference`
        );
        process.exit(1);
      }
      break;
    }
    case 'oracledb': {
      try {
        require('oracledb');
      } catch (e) {
        logger.main.error(`Selected database type is oracledb, but npm package oracledb was not installed.`);
        logger.main.error(
          `Please run npm i oracledb to install or refer to https://www.npmjs.com/package/oracledb for reference`
        );
        process.exit(1);
      }
      break;
    }
    default: {
      logger.main.error(`No database type was specified.`);
      process.exit(1);
    }
  }
  /* eslint-enable import/no-extraneous-dependencies, global-require */
}


function onListening() {
  var addr = server.address();
  var bind = typeof addr === 'string'
    ? 'pipe ' + addr
    : 'port ' + addr.port;
    logger.main.info('Listening on ' + bind);
}
