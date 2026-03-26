# Deploy This Express App to AWS EC2 (Ubuntu)

This guide deploys the current project to an AWS EC2 Ubuntu server from zero to finish.

It covers:

- EC2 launch configuration
- Security group setup
- SSH access
- Node.js installation
- App upload
- PM2 process manager
- Nginx reverse proxy
- Optional Elastic IP
- Optional domain + HTTPS with Certbot

Production note:

- This app currently uses the Tailwind Play CDN in the page templates.
- Tailwind's official docs say the Play CDN is meant for development, not production.
- The app will still run on EC2, but for a real production setup you should later switch to a built CSS file.

As of March 26, 2026, Node.js `v24` is the Active LTS release, so this guide uses Node 24.

## 1. Prerequisites

You need:

- An AWS account
- A key pair for EC2 login
- This project code on your local machine
- A terminal on your local machine
- Optional: a GitHub repo for this project
- Optional: a domain name if you want HTTPS

Project assumptions:

- App entry file: `server.js`
- App port: `3000`
- View engine: `hbs`
- Start command: `npm start`

## 2. Launch the EC2 instance

Open the EC2 console:

- https://console.aws.amazon.com/ec2/

Create the instance with these settings:

1. Click `Launch instance`
2. Name: `express-hbs-tailwind-app`
3. AMI: `Ubuntu Server 24.04 LTS`
4. Instance type: `t3.micro`
5. Key pair:
   - Create or select an existing key pair
   - Download the `.pem` file and keep it safe
6. Network settings:
   - `Auto-assign public IP`: `Enable`
   - Create a new security group
7. Security group inbound rules:
   - `SSH` / TCP / `22` / Source: `My IP`
   - `HTTP` / TCP / `80` / Source: `0.0.0.0/0`
   - `HTTPS` / TCP / `443` / Source: `0.0.0.0/0`
   - If IPv6 is enabled, also add:
     - `HTTP` / TCP / `80` / Source: `::/0`
     - `HTTPS` / TCP / `443` / Source: `::/0`
8. Storage:
   - `8 GB` is enough for this app
   - `16 GB` is more comfortable if you plan to grow it
9. Click `Launch instance`

Important:

- Keep SSH port `22` restricted to your IP, not `0.0.0.0/0`
- Do not open port `3000` publicly if you are using Nginx

## 3. Optional but recommended: allocate an Elastic IP

If you stop and start a normal EC2 instance, its public IP can change.
Elastic IP gives you a stable public IP.

In the AWS console:

1. EC2 console
2. `Network & Security`
3. `Elastic IPs`
4. `Allocate Elastic IP address`
5. Select the new Elastic IP
6. `Actions` -> `Associate Elastic IP address`
7. Select your EC2 instance
8. Associate it

Optional AWS CLI version:

```bash
aws ec2 allocate-address --domain vpc
aws ec2 associate-address --instance-id <INSTANCE_ID> --allocation-id <ALLOCATION_ID>
```

## 4. Connect to the EC2 instance

For Ubuntu AMIs, the default SSH username is `ubuntu`.

From Windows PowerShell:

```powershell
ssh -i "C:\path\to\your-key.pem" ubuntu@<EC2_PUBLIC_IP>
```

From macOS/Linux:

```bash
chmod 400 /path/to/your-key.pem
ssh -i /path/to/your-key.pem ubuntu@<EC2_PUBLIC_IP>
```

If you use the EC2 browser terminal instead:

1. Open EC2
2. Select the instance
3. Click `Connect`
4. Use `EC2 Instance Connect`

## 5. Update the server and install base packages

Run these commands on the Ubuntu server:

```bash
sudo apt update
sudo apt upgrade -y
sudo apt install -y curl git build-essential nginx
```

Check Nginx:

```bash
sudo systemctl status nginx
```

If needed:

```bash
sudo systemctl enable nginx
sudo systemctl start nginx
```

## 6. Install Node.js with nvm

Install `nvm`:

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.4/install.sh | bash
```

Load `nvm` into the current shell:

```bash
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
[ -s "$NVM_DIR/bash_completion" ] && \. "$NVM_DIR/bash_completion"
```

Install Node 24 and make it default:

```bash
nvm install 24
nvm alias default 24
nvm use 24
```

Verify:

```bash
node -v
npm -v
```

## 7. Upload the app to the server

Recommended app directory:

```bash
mkdir -p ~/apps
```

### Option A: Deploy from GitHub

Run on the EC2 server:

```bash
cd ~/apps
git clone <YOUR_GIT_REPO_URL> express-hbs-tailwind-app
cd ~/apps/express-hbs-tailwind-app
npm install --omit=dev
```

### Option B: Copy the local folder directly from your computer

Run this from your local Windows PowerShell:

```powershell
scp -i "C:\path\to\your-key.pem" -r "C:\Users\Jikkumon\Documents\SmecStudents\Express" ubuntu@<EC2_PUBLIC_IP>:~/apps/
```

Then SSH back into the server and run:

```bash
mv ~/apps/Express ~/apps/express-hbs-tailwind-app
cd ~/apps/express-hbs-tailwind-app
npm install --omit=dev
```

## 8. Test the app manually first

On the server:

```bash
cd ~/apps/express-hbs-tailwind-app
PORT=3000 npm start
```

Open a second SSH terminal and test locally on the server:

```bash
curl http://127.0.0.1:3000
```

If it works, stop the app with `Ctrl + C`.

## 9. Run the app in the background with PM2

Install PM2 globally:

```bash
npm install -g pm2
```

Start the app:

```bash
cd ~/apps/express-hbs-tailwind-app
PORT=3000 NODE_ENV=production pm2 start server.js --name express-app --time
```

Check PM2:

```bash
pm2 status
pm2 logs express-app
```

Save the process list:

```bash
pm2 save
```

Enable PM2 on reboot:

```bash
pm2 startup systemd -u ubuntu --hp /home/ubuntu
```

PM2 will print one more `sudo ...` command.
Copy that exact command from the output and run it.

Then run:

```bash
pm2 save
```

## 10. Configure Nginx as a reverse proxy

Create the Nginx site config:

```bash
sudo tee /etc/nginx/sites-available/express-hbs-tailwind-app > /dev/null <<'EOF'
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

Enable the site:

```bash
sudo ln -sf /etc/nginx/sites-available/express-hbs-tailwind-app /etc/nginx/sites-enabled/express-hbs-tailwind-app
sudo rm -f /etc/nginx/sites-enabled/default
```

Test Nginx config:

```bash
sudo nginx -t
```

Reload Nginx:

```bash
sudo systemctl reload nginx
```

Now test in your browser:

```text
http://<EC2_PUBLIC_IP>
```

If you used an Elastic IP:

```text
http://<ELASTIC_IP>
```

## 11. Optional: use your own domain

If you have a domain:

1. Go to your DNS provider
2. Create an `A` record:
   - Host: `@`
   - Value: your EC2 Elastic IP
3. Optional: create another `A` record:
   - Host: `www`
   - Value: your EC2 Elastic IP
4. Wait for DNS propagation

Update Nginx config:

```bash
sudo nano /etc/nginx/sites-available/express-hbs-tailwind-app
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

## 12. Optional: enable HTTPS with Certbot

Only do this after:

- your domain points to the EC2 server
- port `80` is open in the security group
- Nginx is already serving the site over HTTP

Install Certbot:

```bash
sudo apt install -y snapd
sudo snap install core
sudo snap refresh core
sudo snap install --classic certbot
sudo ln -sf /snap/bin/certbot /usr/bin/certbot
```

Get and install the certificate automatically for Nginx:

```bash
sudo certbot --nginx -d example.com -d www.example.com
```

Test renewal:

```bash
sudo certbot renew --dry-run
```

Now test:

```text
https://example.com
https://www.example.com
```

## 13. Useful day-2 commands

### See app logs

```bash
pm2 logs express-app
```

### Restart the app

```bash
pm2 restart express-app
```

### Stop the app

```bash
pm2 stop express-app
```

### Remove the app from PM2

```bash
pm2 delete express-app
```

### Check Nginx status

```bash
sudo systemctl status nginx
```

### Reload Nginx after config changes

```bash
sudo nginx -t
sudo systemctl reload nginx
```

### Check if the Node app is listening on port 3000

```bash
ss -tulpn | grep :3000
```

### Test Nginx locally on the server

```bash
curl -I http://127.0.0.1
curl -I http://127.0.0.1:3000
```

## 14. How to deploy updates later

### If you deployed from GitHub

```bash
cd ~/apps/express-hbs-tailwind-app
git pull
npm install --omit=dev
pm2 restart express-app
```

### If you deployed by copying files manually

Copy the changed files again from your local machine, then run:

```bash
cd ~/apps/express-hbs-tailwind-app
npm install --omit=dev
pm2 restart express-app
```

## 15. Quick troubleshooting checklist

If the site does not open:

1. Confirm the EC2 instance is `running`
2. Confirm the security group allows:
   - `22` from your IP
   - `80` from `0.0.0.0/0`
   - `443` from `0.0.0.0/0` if using HTTPS
3. Confirm Nginx is running:

```bash
sudo systemctl status nginx
```

4. Confirm the Node app is running:

```bash
pm2 status
pm2 logs express-app
```

5. Confirm the app works without Nginx:

```bash
curl http://127.0.0.1:3000
```

6. Confirm Nginx config is valid:

```bash
sudo nginx -t
```

7. If using a domain, confirm DNS points to the correct Elastic IP:

```bash
nslookup example.com
```

## 16. Official references used for this guide

- AWS EC2 launch instance wizard:
  - https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-launch-instance-wizard.html
- AWS SSH connection guide:
  - https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/connect-to-linux-instance.html
- AWS default EC2 usernames:
  - https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/managing-users.html
- AWS create security groups:
  - https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/creating-security-group.html
- AWS security group rules reference:
  - https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/security-group-rules-reference.html
- AWS Elastic IP guide:
  - https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/working-with-eips.html
- Node.js release schedule:
  - https://nodejs.org/en/about/previous-releases
- nvm official install instructions:
  - https://github.com/nvm-sh/nvm
- PM2 quick start:
  - https://pm2.keymetrics.io/docs/usage/quick-start/
- Nginx beginner guide:
  - https://nginx.org/en/docs/beginners_guide.html
- Tailwind Play CDN docs:
  - https://tailwindcss.com/docs/installation/play-cdn
- Certbot instructions:
  - https://certbot.eff.org/instructions?os=snap&tab=standard&ws=nginx
