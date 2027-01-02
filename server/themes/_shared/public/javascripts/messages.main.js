// The message list Angular application.
//
// This lived inline in themes/<theme>/views/index.ejs, duplicated across all
// four themes. The four copies were byte-identical apart from whitespace,
// comment indentation, and the timestamp format in Compact Dark - which is to
// say they had already started to drift, and every change had to be made four
// times. This is the same treatment admin.main.js received in 59639629.
//
// Everything the server used to decide with EJS conditionals is now read from
// window.pagermonConfig, set by the template immediately before this file is
// loaded. The per-theme <script type="text/ng-template" id="/messages.html">
// table markup stays in each theme, because that genuinely differs.

(function () {
  var config = window.pagermonConfig || {};
  // A theme can set its own timestamp format; all of them currently show seconds.
  var timeFormat = config.timeFormat || 'HH:mm:ss';

  var app = angular.module('app', ['ngRoute', 'ngResource', 'ngCookies', 'angular-highlight', 'ui.bootstrap', 'colours'])

    .factory('socket', function ($rootScope) {

      var socket = io({ transports: ['websocket'], upgrade: false });
      return {
        open: function () {
          socket = io({ transports: ['websocket'], upgrade: false });
          socket.open();
        },
        on: function (eventName, callback) {
          socket.on(eventName, function () {
            var args = arguments;
            $rootScope.$apply(function () {
              callback.apply(socket, args);
            });
          });
        },
        emit: function (eventName, data, callback) {
          socket.emit(eventName, data, function () {
            var args = arguments;
            $rootScope.$apply(function () {
              if (callback) {
                callback.apply(socket, args);
              }
            });
          })
        },
        close: function () {
          socket.close();
        }
      };
    })

    .factory('adminSocket', function ($rootScope) {

      var adminSocket = io('/adminio', { transports: ['websocket'], upgrade: false });
      return {
        open: function () {
          adminSocket = io('/adminio', { transports: ['websocket'], upgrade: false });
          adminSocket.open();
        },
        on: function (eventName, callback) {
          adminSocket.on(eventName, function () {
            var args = arguments;
            $rootScope.$apply(function () {
              callback.apply(adminSocket, args);
            });
          });
        },
        emit: function (eventName, data, callback) {
          adminSocket.emit(eventName, data, function () {
            var args = arguments;
            $rootScope.$apply(function () {
              if (callback) {
                callback.apply(adminSocket, args);
              }
            });
          })
        },
        close: function () {
          adminSocket.close();
        }
      };
    })

    .factory('Api', ['$resource',
      function ($resource) {
        return {
          Messages: $resource('/api/messages/'),
          NewMessage: $resource('/api/messages/:id', { id: '@id' }),
          MessageSearch: $resource('/api/messageSearch/'),
          Agencies: $resource('/api/capcodes/agency'),
          Systems: $resource('/api/systems'),
          Aliases: $resource('/api/aliases')
        };
      }])

    .run(function ($anchorScroll, $window) {
      // hack to scroll to top when navigating to new URLS but not back/forward
      var wrap = function (method) {
        var orig = $window.window.history[method];
        $window.window.history[method] = function () {
          var retval = orig.apply(this, Array.prototype.slice.call(arguments));
          $anchorScroll();
          return retval;
        };
      };
      wrap('pushState');
      wrap('replaceState');
    })

    // Controller
    // TODO: optimise this whole section
    .controller('MessageController', ['$scope', '$routeParams', 'Api', 'socket', 'adminSocket', '$cookies', '$location', '$window', '$route', function ($scope, $routeParams, Api, socket, adminSocket, $cookies, $location, $window, $route) {
      // Was rendered by EJS directly into the scope. Note $scope.user is the
      // *string* the server rendered, which is "false" when logged out - and a
      // non-empty string is truthy, so `ng-if="user"` is true either way. That
      // is pre-existing behaviour and is preserved here deliberately; changing
      // it would change which alias column anonymous viewers get.
      $scope.user = config.user;
      $scope.role = config.role;

      // System selection.
      //
      // A view preference, not a security boundary: every viewer may see every
      // system, and this only filters the display. It is kept in a cookie
      // alongside messageLimit and notificationEnabled, so it survives a reload
      // for anonymous viewers too (who matter whenever apiSecurity is off) and
      // needs no schema. Bound through an object because the selector sits in
      // an ng-repeat child scope - see test/templates.bindings.test.js.
      $scope.systemFilter = { selected: {}, systems: [], any: false };

      function readSystemCookie() {
        var raw = $cookies.get('systemFilter') || '';
        var selected = {};
        raw.split(',').forEach(function (id) {
          if (id !== '') selected[id] = true;
        });
        return selected;
      }

      // The value sent to the API: a comma-separated list of ids, or '' for
      // "all systems". Selecting every system is the same as selecting none,
      // and is normalised to '' so the URL stays clean.
      //
      // Derived from the selection map rather than the loaded system list,
      // because the first updateData() runs before GET /api/systems has come
      // back - reading the list there would silently ignore the stored
      // preference on every page load.
      function selectedSystemIds() {
        var ids = Object.keys($scope.systemFilter.selected);
        if (!ids.length) return '';
        if ($scope.systemFilter.systems.length && ids.length === $scope.systemFilter.systems.length) return '';
        return ids.join(',');
      }

      // A system in the URL wins over the stored preference, so a filtered view
      // can be linked to and reloaded.
      $scope.systemFilter.selected = readSystemCookie();
      if ($routeParams.system) {
        var fromUrl = {};
        String($routeParams.system).split(',').forEach(function (id) {
          if (id !== '') fromUrl[id] = true;
        });
        $scope.systemFilter.selected = fromUrl;
      }

      Api.Systems.query().$promise.then(function (systems) {
        $scope.systemFilter.systems = systems;
        // Drop ids for systems that no longer exist, so a stale cookie cannot
        // pin the view to nothing.
        var live = {};
        systems.forEach(function (s) {
          if ($scope.systemFilter.selected[s.id]) live[s.id] = true;
        });
        $scope.systemFilter.selected = live;
        $scope.systemFilter.any = systems.length > 1;
      }, function () {
        // An older server without /api/systems, or a failed request: fall back
        // to showing everything rather than an empty list.
        $scope.systemFilter.systems = [];
        $scope.systemFilter.any = false;
      });

      $scope.toggleSystem = function (id) {
        if ($scope.systemFilter.selected[id]) {
          delete $scope.systemFilter.selected[id];
        } else {
          $scope.systemFilter.selected[id] = true;
        }
        $scope.setCookie('systemFilter', selectedSystemIds());
      };

      $scope.selectAllSystems = function () {
        $scope.systemFilter.selected = {};
        $scope.setCookie('systemFilter', '');
      };

      $scope.systemFilterLabel = function () {
        var ids = selectedSystemIds();
        if (ids === '') return 'All systems';
        var names = $scope.systemFilter.systems
          .filter(function (s) { return $scope.systemFilter.selected[s.id]; })
          .map(function (s) { return s.label || s.name; });
        return names.length === 1 ? names[0] : names.length + ' systems';
      };

      // Alias selection.
      //
      // Unlike the system selection this lives only in the address, never in a
      // cookie: a filtered view can be bookmarked or linked to, and opening the
      // page afresh never hides pages because of a choice made last week.
      var MAX_SHOWN = 100;
      $scope.aliasFilter = { selected: {}, entries: [], shown: [], more: 0, search: '', state: '' };
      String($routeParams.alias || '').split(',').forEach(function (id) {
        if (/^\d+$/.test(id)) $scope.aliasFilter.selected[id] = true;
      });

      $scope.selectedAliasIds = function () {
        return Object.keys($scope.aliasFilter.selected).join(',');
      };

      $scope.aliasSelected = function (entry) {
        return entry.ids.some(function (id) { return $scope.aliasFilter.selected[id]; });
      };

      // One entry per alias as a viewer sees it. Several capcodes can carry the
      // same alias and agency, and would otherwise be identical rows.
      function groupAliases(rows) {
        var systemNames = {};
        rows.forEach(function (row) { systemNames[row.system_id] = row.system_label || row.system_name; });
        var manySystems = Object.keys(systemNames).length > 1;
        var byKey = {};
        var entries = [];
        rows.forEach(function (row) {
          var key = JSON.stringify([row.system_id, row.agency, row.alias]);
          if (!byKey[key]) {
            var detail = [row.agency, manySystems ? systemNames[row.system_id] : ''].filter(Boolean).join(' · ');
            byKey[key] = {
              key: key, alias: row.alias, detail: detail, system_id: row.system_id, ids: [],
              text: (row.alias + ' ' + detail).toLowerCase()
            };
            entries.push(byKey[key]);
          }
          byKey[key].ids.push(row.id);
        });
        return entries;
      }

      function loadAliases() {
        if ($scope.aliasFilter.state === 'loading' || $scope.aliasFilter.state === 'ready') return;
        $scope.aliasFilter.state = 'loading';
        Api.Aliases.query().$promise.then(function (rows) {
          $scope.aliasFilter.entries = groupAliases(rows);
          $scope.aliasFilter.state = 'ready';
          sortAliases();
        }, function () {
          $scope.aliasFilter.state = 'failed';
        });
      }

      // Ticked aliases first. Done on opening rather than on each click, so rows
      // do not move under the pointer.
      function sortAliases() {
        var ticked = $scope.aliasFilter.entries.filter($scope.aliasSelected);
        var rest = $scope.aliasFilter.entries.filter(function (e) { return !$scope.aliasSelected(e); });
        $scope.aliasFilter.entries = ticked.concat(rest.sort(function (a, b) {
          return a.text < b.text ? -1 : (a.text > b.text ? 1 : 0);
        }));
        $scope.searchAliases();
      }

      $scope.searchAliases = function () {
        var words = $scope.aliasFilter.search.toLowerCase().split(/\s+/).filter(Boolean);
        var anySystem = selectedSystemIds() === '';
        var found = $scope.aliasFilter.entries.filter(function (entry) {
          // Only the systems being shown, but never hide a ticked alias.
          if (!anySystem && !$scope.systemFilter.selected[entry.system_id] && !$scope.aliasSelected(entry)) return false;
          return words.every(function (word) { return entry.text.indexOf(word) !== -1; });
        });
        $scope.aliasFilter.shown = found.slice(0, MAX_SHOWN);
        $scope.aliasFilter.more = found.length - $scope.aliasFilter.shown.length;
      };

      $scope.openAliasFilter = function () {
        $scope.aliasFilter.search = '';
        sortAliases();
        loadAliases();
      };

      $scope.toggleAlias = function (entry) {
        var on = !$scope.aliasSelected(entry);
        entry.ids.forEach(function (id) {
          if (on) $scope.aliasFilter.selected[id] = true;
          else delete $scope.aliasFilter.selected[id];
        });
        $scope.updateData(1);
      };

      $scope.clearAliases = function () {
        $scope.aliasFilter.selected = {};
        $scope.updateData(1);
      };

      function tickedAliases() {
        return $scope.aliasFilter.entries.filter($scope.aliasSelected);
      }

      $scope.aliasFilterCount = function () {
        return tickedAliases().length || Object.keys($scope.aliasFilter.selected).length;
      };

      $scope.aliasFilterLabel = function () {
        var count = $scope.aliasFilterCount();
        if (!count) return 'All aliases';
        var ticked = tickedAliases();
        if (count === 1) return ticked.length ? ticked[0].alias : '1 alias';
        return count + ' aliases';
      };

      // What the "Filter:" button above the messages says.
      $scope.filterLabel = function () {
        var parts = [$scope.origQuery, $routeParams.agency, $routeParams.address];
        if ($scope.aliasFilterCount()) parts.push($scope.aliasFilterLabel());
        return parts.filter(Boolean).join(', ');
      };

      // The names are needed for the label when the page opens already filtered.
      if ($scope.selectedAliasIds()) loadAliases();

      // Whether a message arriving live belongs in the list being shown.
      function matchesView(message) {
        var matches = function (pattern, fields) {
          var patt = new RegExp(pattern, 'i');
          return fields.some(function (field) { return patt.test(message[field]); });
        };
        if ($routeParams.q && !matches($routeParams.q, ['message', 'agency', 'address', 'alias', 'source'])) return false;
        if ($routeParams.agency && !matches($routeParams.agency, ['agency'])) return false;
        if ($routeParams.address && !matches($routeParams.address, ['address', 'alias', 'source'])) return false;
        return true;
      }

      // get new message on socket event
      $scope.$on('$viewContentLoaded', function () {

        // Which socket to listen on. This was a nest of EJS conditionals; the
        // rules are unchanged:
        //  - with apiSecurity on, an admin gets the admin namespace, any other
        //    logged-in user gets the public one, and an anonymous visitor gets
        //    neither (they cannot see the page at all).
        //  - with apiSecurity off, an admin gets the admin namespace only when
        //    HideCapcode or pdwMode is on, because those are the modes where
        //    the public feed is redacted. Otherwise everyone shares the public
        //    feed.
        var socketMode;
        if (config.apisecurity) {
          if (config.login && config.role == 'admin') {
            socketMode = adminSocket;
            adminSocket.open();
          } else if (config.login) {
            socketMode = socket;
            socket.open();
            adminSocket.close();
          } else {
            socketMode = socket;
            socket.close();
            adminSocket.close();
          }
        } else if ((config.hidecapcode || config.pdwmode) && config.login && config.role == 'admin') {
          socketMode = adminSocket;
          adminSocket.open();
        } else {
          socketMode = socket;
          socket.open();
          adminSocket.close();
        }

        // Notifications are suppressed only for anonymous visitors under
        // apiSecurity, who receive no messages anyway.
        var notificationsAllowed = !config.apisecurity || config.login;

        socketMode.on('messagePost', function (message) {
          // Client-side filtering, consistent with "view preference only" -
          // no server-side rooms and no new namespace. The emitted row carries
          // system_id for exactly this.
          var wanted = selectedSystemIds();
          if (wanted !== '' && !$scope.systemFilter.selected[message.system_id]) {
            return;
          }
          if ($scope.selectedAliasIds() && !$scope.aliasFilter.selected[message.alias_id]) {
            return;
          }

          if (notificationsAllowed && $scope.notificationEnabled == 'true') {
            if (!message.agency) {
              //Not showing messages for things that we don't know
            } else {
              notify("PagerMon - " + message.agency + " - " + message.alias, message.message);
            }
          }

          // only bother getting the new message if we're on page 1
          if ($scope.init.currentPage === 1) {
            console.log('New Message ID: ' + message.id + ' currentPage: ' + $scope.init.currentPage);
            message.time = Number(message.timestamp);
            var datetime = moment.unix(message.timestamp);
            message.date = datetime.format("YYYY-MM-DD");
            message.timestamp = datetime.format(timeFormat);
            // Every filter in force has to match, as on the server.
            if (matchesView(message)) {
              // By time, as the server lists them: some sources deliver late.
              var at = 0;
              while (at < $scope.messages.length && $scope.messages[at].time > message.time) at++;
              $scope.messages.splice(at, 0, message);
              // Only a full page drops its oldest row; a short one just grows.
              if ($scope.messages.length > ($scope.init.limit || 0)) $scope.messages.pop();
            }
          }
        });
      });

      var latestRequest = 0;

      // updateData() writes the address itself, after which the view already
      // shows what it says. Rebuilding it then would load everything twice and
      // close an open menu, so only do that for an address that came from
      // elsewhere: the browser's back and forward buttons.
      var shownSearch = $window.location.search;
      $scope.$on('$routeUpdate', function () {
        if ($window.location.search !== shownSearch) $route.reload();
      });

      $scope.updateData = function (page, query) {
        // check if browser supports notifications
        if ("Notification" in window) {
          $scope.notificationSupport = true;
        }
        // spinner start
        $scope.spinner = 'fa-spin';
        $scope.loading = true;
        $scope.popoverEl = '';
        // get limit from cookiestore
        var curPage = page || $routeParams.page || '1';
        var limit = $cookies.get('messageLimit') || '';
        $scope.notificationEnabled = $cookies.get('notificationEnabled') || 'true';

        var queryObj = {};
        queryObj.page = curPage;
        queryObj.limit = limit;
        var systemIds = selectedSystemIds();
        if (systemIds !== '') queryObj.system = systemIds;

        if ($routeParams.q || query) {
          $scope.query = query || $routeParams.q;
          $scope.origQuery = query || $routeParams.q;
          $scope.hasQuery = true;
          queryObj.q = query || $routeParams.q;
        } else {
          $scope.query = '';
          $scope.hasQuery = false;
        }

        var aliasIds = $scope.selectedAliasIds();
        $scope.filter = $routeParams.agency || $routeParams.address || aliasIds;
        if ($scope.filter) {
          $scope.hasQuery = true;
          if ($routeParams.agency)
            queryObj.agency = $routeParams.agency;
          if ($routeParams.address)
            queryObj.address = $routeParams.address;
          if (aliasIds)
            queryObj.alias = aliasIds;
        }

        if (page) {
          // if page then we have been passed a page var directly to the updateData func, which means we clicked on a page change button
          // encoding everything prevents issues with some special chars
          var qArray = [];
          if (queryObj.q)
            qArray.push('q=' + encodeURIComponent(queryObj.q));
          if (queryObj.address)
            qArray.push('address=' + encodeURIComponent(queryObj.address));
          if (queryObj.agency)
            qArray.push('agency=' + encodeURIComponent(queryObj.agency));
          if (queryObj.alias)
            qArray.push('alias=' + queryObj.alias); // digits and commas only
          if (queryObj.page > 1)
            qArray.push('page=' + encodeURIComponent(queryObj.page));
          if (queryObj.system)
            qArray.push('system=' + encodeURIComponent(queryObj.system));

          // default query string is "/" - this prevents the state from not passing on firefox
          var qString = '/';
          if (qArray.length > 0) {
            qString = '?' + qArray.join('&');
          }
          window.history.pushState('', '', qString);
          shownSearch = $window.location.search;
        }

        // Pagination window: at most ten page links, centred on the current
        // page once there are more than ten.
        var paginate = function (init) {
          // Nothing found comes back as an empty init. Fill it in, so live
          // messages can still arrive and the page size stays on show.
          init.currentPage = (init.currentPage || 0) + 1;
          init.pageCount = init.pageCount || 0;
          init.limit = init.limit || Number(limit) || ($scope.init && $scope.init.limit) || 20;
          var startPage, endPage;
          if (init.pageCount <= 10) {
            // less than 10 total pages so show all
            startPage = 1;
            endPage = init.pageCount;
          } else {
            // more than 10 total pages so calculate start and end pages
            if (init.currentPage <= 6) {
              startPage = 1;
              endPage = 10;
            } else if (init.currentPage + 4 >= init.pageCount) {
              startPage = init.pageCount - 9;
              endPage = init.pageCount;
            } else {
              startPage = init.currentPage - 5;
              endPage = init.currentPage + 4;
            }
          }
          init.pages = $scope.range(startPage, endPage);
          return init;
        };

        // Ticking several aliases quickly sends several requests. Only the last
        // one's answer may be shown, whatever order they come back in.
        var request = latestRequest = latestRequest + 1;

        var applyResults = function (results) {
          if (request !== latestRequest) return;
          $scope.init = paginate(results.init);
          angular.forEach(results.messages, function (result) {
            result.time = Number(result.timestamp);
            var datetime = moment.unix(result.timestamp);
            result.date = datetime.format("YYYY-MM-DD");
            result.timestamp = datetime.format(timeFormat);
            result.message = $scope.htmlEntities(result.message);
          });
          $scope.spinner = '';
          $scope.loading = false;
          $scope.messages = results.messages;
          // spinner end
        };

        var onError = function (source) {
          return function (error) {
            console.log('Error on Api.' + source + '.query!', error);
            if (request !== latestRequest) return;
            $scope.spinner = '';
            $scope.loading = false;
          };
        };

        if (queryObj.q || queryObj.agency || queryObj.address) {
          Api.MessageSearch.get(queryObj).$promise.then(applyResults, onError('MessageSearch'));
        } else {
          var listQuery = { page: curPage, limit: limit };
          if (systemIds !== '') listQuery.system = systemIds;
          if (aliasIds) listQuery.alias = aliasIds;
          Api.Messages.get(listQuery).$promise.then(applyResults, onError('Messages'));
        }
      };
      // run the updateData function on load
      $scope.updateData();

      // helper functions below
      $scope.range = function (min, max, step) {
        step = step || 1;
        var input = [];
        for (var i = min; i <= max; i += step) {
          input.push(i);
        }
        return input;
      };

      $scope.htmlEntities = function (str) {
        return String(str).replace(/&/g, '&amp;').replace(/</g, ' ').replace(/>/g, ' ').replace(/"/g, '&quot;');
      }

      $scope.padDigits = function (number, digits) {
        return Array(Math.max(digits - String(number).length + 1, 0)).join(0) + number;
      }

      $scope.setCookie = function (cookie, value) {
        var expireDate = new Date();
        expireDate.setDate(expireDate.getDate() + 30);
        $cookies.put(cookie, value, { 'expires': expireDate });
        $scope.updateData($scope.init.currentPage);
      };

      $scope.toggleNotifications = function () {
        if ($scope.notificationEnabled == 'true') {
          $scope.setCookie('notificationEnabled', 'false');
        } else {
          $scope.setCookie('notificationEnabled', 'true');
          Notification.requestPermission(function (permission) {
            if (!('permission' in Notification)) {
              Notification.permission = permission;
            }
          });
        }
      };

      $scope.clearSearch = function () {
        $scope.query = '';
      };

      // destroy socket when we navigate away
      $scope.$on('$destroy', function () {
        socket.close();
      });

    }])

    // Routes
    .config(['$routeProvider', '$locationProvider', function ($routeProvider, $locationProvider) {
      $routeProvider
        .when('/', {
          templateUrl: '/messages.html',
          controller: 'MessageController',
          reloadOnSearch: false // see $routeUpdate in the controller
        })
        .when('/:page', {
          templateUrl: '/messages.html',
          controller: 'MessageController',
          reloadOnSearch: false // see $routeUpdate in the controller
        })
      $locationProvider.html5Mode({ enabled: true, requireBase: false, rewriteLinks: false });
    }]);

  window.notify = function notify(notifyTitle, notifyMessage) {
    if (!("Notification" in window)) {
      console.log("This browser does not support desktop notification");
    } else if (Notification.permission === "granted") {
      var options = {
        body: notifyMessage,
        icon: '/favicon.ico'
      };
      var notification = new Notification(notifyTitle, options);
    }
    else if (Notification.permission !== 'denied') {
      Notification.requestPermission(function (permission) {
        if (!('permission' in Notification)) {
          Notification.permission = permission;
        }

        if (permission === "granted") {
          var options = {
            body: notifyMessage,
            icon: '/favicon.ico',
          };
          var notification = new Notification(notifyTitle, options);
        }
      });
    }
  };
})();
