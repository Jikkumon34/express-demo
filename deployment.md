# Simple AWS EC2 Deployment Guide

This project can be deployed on an AWS EC2 Ubuntu server with:

- Node.js
- PM2
- Nginx

Important:

- This app uses Tailwind Play CDN in the templates.
- It will work on EC2.
- For real production, later switch to built CSS instead of CDN.

## 1. Create EC2 instance

In AWS EC2:

1. Click `Launch instance`
2. Name: `express-app`
3. AMI: `Ubuntu Server 24.04 LTS`
4. Instance type: `t3.micro`
5. Create or select a key pair
6. Enable public IP
7. Create security group with these inbound rules:
   - SSH `22` from `My IP`
   - HTTP `80` from `0.0.0.0/0`
   - HTTPS `443` from `0.0.0.0/0`
8. Launch the instance

Optional:

- Allocate and attach an Elastic IP so your server IP does not change

## 2. Connect to server

Ubuntu username is:

```bash
ubuntu
```

From Windows PowerShell:

```powershell
ssh -i "C:\path\to\key.pem" ubuntu@<EC2_PUBLIC_IP>
```

From macOS/Linux:

```bash
chmod 400 /path/to/key.pem
ssh -i /path/to/key.pem ubuntu@<EC2_PUBLIC_IP>
```

## 3. Install server packages

Run on EC2:

```bash
sudo apt update
sudo apt upgrade -y
sudo apt install -y curl git build-essential nginx
```

Start and enable Nginx:

```bash
sudo systemctl enable nginx
sudo systemctl start nginx
```

## 4. Install Node.js

Install `nvm`:

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.4/install.sh | bash
```

gi

```bash
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
[ -s "$NVM_DIR/bash_completion" ] && \. "$NVM_DIR/bash_completion"
```

Install Node 24:

```bash
nvm install 24
nvm use 24
nvm alias default 24
```

Check:

```bash
node -v
npm -v
```

## 5. Upload project

Create app folder:

```bash
mkdir -p ~/apps
cd ~/apps
```

### Option A: If code is on GitHub

```bash
git clone <YOUR_GIT_REPO_URL> express-app
cd express-app
npm install --omit=dev
```

### Option B: Copy from your local machine

From local Windows PowerShell:

```powershell
scp -i "C:\path\to\key.pem" -r "C:\Users\Jikkumon\Documents\SmecStudents\Express" ubuntu@<EC2_PUBLIC_IP>:~/apps/
```

Then on EC2:

```bash
mv ~/apps/Express ~/apps/express-app
cd ~/apps/express-app
npm install --omit=dev
```

## 6. Test app

Run:

```bash
cd ~/apps/express-app
PORT=3000 npm start
```

Test in another SSH tab:

```bash
curl http://127.0.0.1:3000
```

If it works, stop with:

```bash
Ctrl + C
```

## 7. Run app with PM2

Install PM2:

```bash
npm install -g pm2
```

Start app:

```bash
cd ~/apps/express-app
PORT=3000 NODE_ENV=production pm2 start server.js --name express-app
```

Check:

```bash
pm2 status
pm2 logs express-app
```

Save PM2 process:

```bash
pm2 save
```

Enable PM2 on reboot:

```bash
pm2 startup systemd -u ubuntu --hp /home/ubuntu
```

PM2 will show one more `sudo` command.
Run that command, then run:

```bash
pm2 save
```

## 8. Configure Nginx

Create config:

```bash
sudo tee /etc/nginx/sites-available/express-app > /dev/null <<'EOF'
server {
    listen 80;
    listen [::]:80;
    server_name _;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }
}
EOF
```

Enable it:

```bash
sudo ln -sf /etc/nginx/sites-available/express-app /etc/nginx/sites-enabled/express-app
sudo rm -f /etc/nginx/sites-enabled/default
```

Test and reload:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

Now open:

```text
http://<EC2_PUBLIC_IP>
```

## 9. Optional domain setup

Point your domain to the EC2 public IP or Elastic IP.

Add DNS records:

- `A` record for `@` -> your server IP
- `A` record for `www` -> your server IP

Then edit Nginx:

```bash
sudo nano /etc/nginx/sites-available/express-app
```

Change:

```nginx
server_name _;
```

to:

```nginx
server_name example.com www.example.com;
```

Then run:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## 10. Optional HTTPS with Certbot

Install:

```bash
sudo apt install -y snapd
sudo snap install core
sudo snap refresh core
sudo snap install --classic certbot
sudo ln -sf /snap/bin/certbot /usr/bin/certbot
```

Generate SSL:

```bash
sudo certbot --nginx -d example.com -d www.example.com
```

Test renewal:

```bash
sudo certbot renew --dry-run
```

## 11. Update app later

If using Git:

```bash
cd ~/apps/express-app
git pull
npm install --omit=dev
pm2 restart express-app
```

## 12. Useful commands

PM2:

```bash
pm2 status
pm2 logs express-app
pm2 restart express-app
pm2 stop express-app
```

Nginx:

```bash
sudo systemctl status nginx
sudo nginx -t
sudo systemctl reload nginx
```

Port check:

```bash
ss -tulpn | grep :3000
```

Local test:

```bash
curl http://127.0.0.1:3000
curl -I http://127.0.0.1
```
