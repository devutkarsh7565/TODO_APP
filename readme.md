Part 1: Deployment Documentation
Project structure
text
Todo_app/
├── client/ # React frontend (Vite)
├── server/ # Node.js + Express backend (in-memory store)
└── .gitignore
Step-by-step deployment on Floci EC2

1. Local development and testing

Created React frontend with Vite, Node.js backend with Express.

Backend uses an in-memory array (todos) with id, text, completed — no database.

Tested locally: backend on localhost:3000, frontend on localhost:5173.

Pushed code to GitHub.

2. EC2 instance on Floci

Launched an Ubuntu EC2 instance inside Floci (runs as a Docker container on your Mac).

Floci mapped ports:

Instance port 22 → host port 2200 (SSH)

Instance port 80 → host port 30000 (HTTP)

Security Group rules: port 80 and 3000 with source 0.0.0.0/0 (Floci only publishes ports when source is 0.0.0.0/0).

3. SSH access

bash
ssh -p 2200 root@127.0.0.1
Floci's sshd doesn't auto-start after container restart (known bug). Fix:

bash
docker exec -it floci-aws-ec2-i-7f2f3334316fa8cd2 /bin/bash
/usr/sbin/sshd 4. Node.js and npm installation inside instance

Installed nvm, then Node 24.

Hit error: libatomic.so.1: cannot open shared object file. Fixed with:

bash
apt update && apt install -y libatomic1 5. Backend setup

bash
cd /home/TODO_APP/server
npm install
npm install -g pm2
pm2 start server.js --name todo-backend
pm2 save
pm2 startup
Verified: curl http://localhost:3000/api/todos → [].

6. Frontend build

Changed API URL in client/src/App.jsx to relative path:

jsx
const API = '/api/todos';
Built:

bash
cd /home/TODO_APP/client
npm install
npm run build
Output in dist/.

7. Apache configuration

Copied build to Apache document root:

bash
mkdir -p /var/www/todo-app
cp -r /home/TODO_APP/client/dist/\* /var/www/todo-app/
chown -R www-data:www-data /var/www/todo-app
Enabled proxy modules:

bash
a2enmod proxy proxy_http
Configured vhost /etc/apache2/sites-available/000-default.conf:

apache
<VirtualHost 172.31.0.10:80>
ServerName \_
DocumentRoot /var/www/todo-app

    <Directory /var/www/todo-app>
        Options -Indexes +FollowSymLinks
        AllowOverride All
        Require all granted
        FallbackResource /index.html
    </Directory>

    ProxyRequests Off
    ProxyPass /api/ http://127.0.0.1:3000/api/
    ProxyPassReverse /api/ http://127.0.0.1:3000/api/

</VirtualHost>
Key fix: Floci's IMDS proxy occupies 169.254.169.254:80, so Apache couldn't bind to 0.0.0.0:80. Solution: bind Apache only to the instance's private IP 172.31.0.10:80 (from hostname -I).

Updated /etc/apache2/ports.conf to Listen 172.31.0.10:80.

Restarted Apache. Note: systemctl doesn't work inside Floci containers (no systemd as PID 1). Used:

bash
apache2ctl restart 8. Verification

bash
curl -I http://172.31.0.10:80 # 200 OK
curl http://172.31.0.10:80/api/todos # [] (proxied to Node)
Browser: http://localhost:30000 → Todo app works.

Part 2: Simple Analogy to Understand Floci EC2 Deployment
Think of your Mac as a building, and the EC2 instance as a room inside that building.

The room (EC2 instance) has its own internal doors: door 80 (web) and door 22 (SSH). These are inside the room.

You can't walk into the room directly from the street. So Floci builds front doors on the building's street side:

Street door 30000 → opens into room's door 80

Street door 2200 → opens into room's door 22

When you type http://localhost:30000, you walk through street door 30000, and Floci leads you to door 80 inside the room.

Inside the room, you placed:

Apache at door 80, acting as a receptionist: if someone asks for a static file (React page), it hands it over; if someone asks for /api/..., it walks to the back room (Node on port 3000) and brings back the answer.

Node.js backend in the back room on port 3000, holding the todo data in memory.

PM2 as a supervisor who makes sure the backend worker never sleeps and restarts him if he falls.

The IMDS proxy is like a building notice board fixed at a specific address (169.254.169.254:80). Apache initially tried to stand at "all addresses", bumped into the notice board, and failed. Fix: tell Apache to stand only at the room's own private address (172.31.0.10:80), away from the notice board.

Part 3: PM2 Explained
What it is: A process manager for Node.js applications.

Why you need it:

If you run node server.js directly, the process dies when you close the terminal or if it crashes.

PM2 keeps the process alive, restarts it on crash, and can auto-start on boot.

How it works: PM2 runs as a daemon. It spawns your Node app as a child process, monitors it, and restarts it if it exits unexpectedly.

Common commands:

bash
pm2 start server.js --name todo-backend # start app with a name
pm2 status # list running apps
pm2 logs todo-backend # view logs
pm2 restart todo-backend # restart
pm2 stop todo-backend # stop
pm2 delete todo-backend # remove from PM2
pm2 save # save current process list
pm2 startup # generate boot-start command
pm2 save + pm2 startup: pm2 save writes the current process list to ~/.pm2/dump.pm2. pm2 startup creates a system service that runs pm2 resurrect on boot, which reads that dump and restarts your apps. On Floci (no systemd), this boot hook won't actually fire — so after a container restart you need to manually run pm2 start server.js again.

Part 4: Apache2 Explained
What it is: A web server. It listens on a port (usually 80), receives HTTP requests, and sends back responses.

In this deployment, Apache plays two roles:

Static file server: When a browser requests / or /assets/index.js, Apache reads the file from /var/www/todo-app/ and sends it back. React's built files (HTML, JS, CSS) are served this way.

Reverse proxy: When a browser requests /api/todos, Apache doesn't have that file. Instead, the ProxyPass directive tells Apache: "forward this request to http://127.0.0.1:3000/api/todos, get the response from Node, and pass it back to the browser." The browser never knows Node exists on port 3000.

Why use Apache instead of exposing Node directly?

One public port (80) for everything — browser doesn't need to know about port 3000.

Apache handles static files efficiently.

In production, you'd add HTTPS, compression, caching, rate limiting at Apache level.

Key directives used:

DocumentRoot /var/www/todo-app — where static files live.

FallbackResource /index.html — for React SPA routing: any URL not matching a file returns index.html, so refreshing /some-route doesn't 404.

ProxyPass /api/ http://127.0.0.1:3000/api/ — forward /api/\* to Node.

ProxyPassReverse — rewrites redirect headers from Node so the browser stays on Apache's address.

Restarting Apache on Floci: systemctl restart apache2 fails because the container has no systemd. Use apache2ctl restart instead. Config test: apache2ctl configtest.

Quick reference: the two servers and their roles
Component Port Role
Apache2 80 (private IP 172.31.0.10) Serves React static files + proxies /api to Node
Node.js backend (PM2) 3000 (localhost only) Handles todo API, stores data in memory
Floci port forward Host 30000 → instance 80 Lets your Mac browser reach Apache
Floci SSH forward Host 2200 → instance 22 Lets you SSH into the instance
If you want, I can also write this up as a README.md you can commit to the repo.
