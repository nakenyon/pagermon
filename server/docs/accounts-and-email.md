# Accounts and email

How to set up outgoing email, self-service password reset and login details for new
users.

## Password reset

Users can reset their own password from a link emailed to the address on their
account, so growing the userbase does not mean the admin setting passwords by
hand. It is **off by default** and needs two things configured first.

### Setup

1. **Admin → Settings → General → Site URL.** The external address people reach
   this server on, including the scheme (`https://pager.example.com`). Reset
   links are built from it, so the feature stays off until it is set. It can
   also come from the `PAGERMON_URL` environment variable, which wins over the
   setting.

   This is deliberately *not* derived from the incoming request. A forged `Host`
   header would otherwise put an attacker's address into an otherwise genuine
   reset email.

2. **Admin → Settings → Email.** Tick **Enable Email**, then fill in your own mail
   server or relay:

   | Field | Notes |
   | --- | --- |
   | SMTP Host / Port | 587 with Implicit TLS **off** for STARTTLS submission, or 465 with it **on** |
   | Implicit TLS | On means the connection is encrypted from the first byte (465) |
   | Require STARTTLS | On for port 587. Off allows plaintext delivery if the server refuses to upgrade |
   | Verify Certificate | Leave on. Only disable for an internal relay with a self-signed cert |
   | Username / Password | Leave blank for an unauthenticated relay |
   | From Address / Name | What recipients see |

   Save, then use **Send test email** — it validates the connection, TLS and
   credentials and sends to your own address, reporting the real SMTP error if
   something is wrong.

   This is separate from the SMTP *plugin*, which forwards pager messages to
   subscribers. They can use the same server; they are configured independently.

3. **Admin → Settings → Sign-in → Self-Service Password Reset.** Turn it on. A
   "Forgot your password?" link appears on the login page.

Set **Minimum Password Length** while you are there (default 10). It applies to
registration, password changes and admin-created accounts; existing passwords
are untouched.

### How it works

A request mints a single-use link valid for 60 minutes by default. Only a hash
of the token is stored, so database access does not yield working links, and
asking for a new link invalidates the previous one. Setting a new password does
not log you in — you log in with it, which proves it works.

The "forgot" form always says the same thing whether or not the address is
registered. That is intentional: a distinguishable response tells an attacker
which addresses have accounts.

Two things follow from enabling this, both by design:

* **Changing your password signs you out everywhere else.** Sessions are tied to
  the password they were issued against, so a reset actually evicts anyone
  already holding a stolen session cookie. Admin-initiated resets do this too.
* **Changing your email address now requires confirming it.** The new address
  only takes effect once its confirmation link is clicked, and the old address
  is notified. Without that, anyone with a live session could repoint the
  recovery address and then reset the password.

Changing your own password also requires entering your current one.

## Emailing login details to new users

Once the Site URL and Email settings above are in place, **Admin → Users → New**
offers **Email login details to this user**, on by default. It sends the address
of the paging log, their username and a generated temporary password, which only
lets them choose their own: every other page and API call is refused until they
do. The temporary password expires after 7 days; use **Reset Password** on their
page to give them another. If the email cannot be sent the user is not created, so you can
try again. Untick it to set a password yourself. Self-service reset does not need to be on.

API clients creating users can send `"invite": true` in place of a password.

## If you are not using HTTPS

Session and CSRF cookies are marked `secure` when the Site URL is `https://`,
which means browsers will not send them over plain HTTP. If you set an `https`
Site URL but reach an instance over `http`, logins on that instance will stop
working — set `SECURE_COOKIES=false` to override. Note that reset tokens travel
in the clear without TLS, which materially weakens the feature.
