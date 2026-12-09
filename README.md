# Sprint2

Sprint2 is the second iteration of my blog web application project built with Node.js, Express, MongoDB, and EJS.

This version expands on the earlier account system by improving the user profile experience and adding more personalized profile features. The focus of this sprint was building out the app in a more realistic direction by adding media customization, additional user-facing pages, and more structure around the profile flow after login.

Rather than treating this as a finished production app, I see it as a meaningful sprint in an iterative full-stack project. It shows how I added features over time and continued building on an existing codebase instead of starting over.

## What this sprint adds

Compared to the earlier version, Sprint2 adds or expands:

- banner image upload support
- a profile picture upload prompt after login for users who have not customized their profile yet
- additional profile navigation
- text page routing for user-specific content
- FAQ, About, and Contact pages
- more personalized profile customization features

## Current functionality

At this stage, the application supports:

- user registration
- login with hashed passwords
- email verification flow
- session-based authentication
- profile picture upload and removal
- banner image upload and removal
- dynamic user profile rendering with EJS
- supporting pages like FAQ, About, and Contact

## Tech used

- Node.js
- Express
- MongoDB Atlas
- Mongoose
- EJS
- express-session
- bcrypt / bcryptjs
- Nodemailer
- Multer
- dotenv
- HTML
- CSS

## Why I built it this way

This project was developed as part of a sprint-based software engineering workflow. Because of that, each version focused on extending the previous one with a specific set of new features.

For Sprint2, I wanted to move beyond basic authentication and make the user profile feel more like the foundation of a real platform. That meant adding more customization, more routes, and more dynamic rendering so the app felt less like a static prototype and more like an evolving full-stack application.

## Running the project locally

Clone the repository:

```bash
git clone https://github.com/chanse-syres/Sprint2.git
cd Sprint2
```

Install dependencies:

```bash
npm install
```

Create a `.env` file in the project root and add your environment variables:

```env
SESSION_SECRET=your_session_secret
LOGININFO=your_mongodb_connection_string
MAIL_SERVICE=your_email_service
MAIL_USER=your_email_address
MAIL_PASS=your_email_password_or_app_password
```

Start the server:

```bash
node app.js
```

Then open:

```bash
http://localhost:3000
```

## What I worked on in this sprint

Some of the main things I implemented or extended in this version include:

- expanding the user model to support additional profile media
- handling profile picture uploads through Multer
- adding banner image upload support
- building additional Express routes for profile-related pages
- rendering more user-facing views with EJS
- extending the post-login flow with a profile setup prompt
- continuing the integration between Express, MongoDB, sessions, and templates

## What this project demonstrates

This repo shows experience with:

- iterative development across sprints
- extending an existing Express application
- working with MongoDB and Mongoose models
- handling user sessions and authentication flow
- file upload handling on the server
- dynamic rendering with EJS templates
- adding new routes and features without rebuilding the whole app from scratch

## Project notes

This is still a course sprint project, so some areas are more complete than others.

The strongest value in this repo is not that it is a finished blogging platform, but that it shows clear feature growth from one sprint to the next. It reflects how I approached development incrementally: get the core account system working first, then expand the user experience and profile functionality in the next sprint.

## Next steps

If I continue building this project further, the next improvements would likely be:

- finishing the content features more fully
- improving validation and error handling
- tightening security around uploads and session handling
- improving the visual design and consistency of the interface
- adding richer posting features for text, image, and video content
- adding tests and cleanup across the codebase

## Author

**Chanse Syres**

This project reflects part of my software engineering and web development practice, especially around iterative feature development, backend routing, authentication, templating, and building on an existing full-stack codebase over multiple sprints.


## Account verification and profile images

Use Node.js 20.19 or newer. Configure a deliverable `MAIL_USER` and the existing mail and session settings before starting the application. New accounts and existing accounts without a verification date must confirm the email address on record before creating an authenticated session. Sign in with the existing password to request another code. Codes expire after ten minutes and allow five attempts. Requests within one minute reuse the existing email.

Profile images accept JPEG, PNG or WebP up to 4 MiB and 16 megapixels. The application decodes the image and saves a resized WebP in MongoDB. Keep the previous public upload directories for users whose profiles still reference legacy files. Express reads and converts those files through the image handler. The first `npm test` downloads and caches a MongoDB test binary. The suite uses a temporary loopback database and an in-memory mail transport.
