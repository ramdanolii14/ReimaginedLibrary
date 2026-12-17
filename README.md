# Reimagined Library

A self-hosted file archive built with Next.js and PostgreSQL. Keep copies of downloaded or uploaded files, add useful metadata, and let anyone browse or download the collection without an account.

Only the administrator can upload files. There is no public registration.

## Features

- Public file catalogue with search and tag filters
- Public downloads without signing in
- Administrator-only sign in and uploads
- Live upload progress with a separate server-side media processing state
- Dedicated admin file manager with search, pagination, metadata editing, filename renaming, and full asset deletion
- File title, description, original filename, tags, size, MIME type, and SHA-256 checksum
- Streaming uploads to local storage
- HTTP range support for resumable downloads
- HLS renditions encoded as H.264/AAC with approximately 2 MB target segments
- PostgreSQL metadata with file contents stored separately on disk
- Responsive interface with Lucide icons
- Automatic WebP previews extracted from image, PDF, and video uploads
- HLS video streaming with a custom player and seekable segments
- Original video downloads remain a single, complete file
- Thumbnail generation for files already in the archive

## Requirements

- Arch Linux or another Linux distribution
- Node.js 20.9 or newer. Node.js 22 is recommended.
- npm
- PostgreSQL 14 or newer

## 1. Install packages on Arch Linux

```bash
sudo pacman -S --needed nodejs npm postgresql poppler ffmpeg
```

Check the installed versions:

```bash
node --version
npm --version
psql --version
```

## 2. Initialise PostgreSQL

A new PostgreSQL installation needs an initial database cluster. Skip `initdb` if you already have a working cluster.

```bash
sudo -iu postgres initdb -D /var/lib/postgres/data
sudo systemctl enable --now postgresql
```

Generate a URL-friendly password for the database user (hex characters avoid URL-encoding issues):

```bash
openssl rand -hex 24
```

Create a dedicated database user and database:

```bash
sudo -iu postgres psql
```

Run these SQL statements in the PostgreSQL prompt. Replace the example password with a strong password.

```sql
CREATE USER reimaginedlibrary WITH PASSWORD 'replace-with-a-strong-password';
CREATE DATABASE reimaginedlibrary OWNER reimaginedlibrary;
\q
```

## 3. Clone and install the project

```bash
git clone https://github.com/ramdanolii14/ReimaginedLibrary.git
cd ReimaginedLibrary
npm install
```

## 4. Configure environment variables

Create your local environment file:

```bash
cp .env.example .env.local
```

Generate a random session secret:

```bash
openssl rand -base64 48
```

Generate the administrator password hash:

```bash
node scripts/hash-password.mjs
```

Enter a password with at least 12 characters. The script prints a complete `ADMIN_PASSWORD_HASH` assignment with dollar signs escaped for Next.js. Copy that entire line into `.env.local`, replacing the existing setting.

Edit `.env.local`:

```env
DATABASE_URL="postgresql://reimaginedlibrary:replace-with-a-strong-password@127.0.0.1:5432/reimaginedlibrary"
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD_HASH="\$2b\$12\$paste-the-escaped-bcrypt-hash-here"
AUTH_SECRET="paste-the-random-secret-here"
FILE_STORAGE_PATH="./storage/objects"
FILE_THUMBNAIL_PATH="./storage/thumbnails"
FILE_HLS_PATH="./storage/hls"
MAX_UPLOAD_BYTES="10737418240"
NEXT_PUBLIC_SITE_URL="http://localhost:3000"
```

Use the same database password that you set when creating the PostgreSQL user. URL-encode special characters in the password if you choose a password containing reserved URL characters. Set `NEXT_PUBLIC_SITE_URL` to the public origin when hosting the archive on another domain.



Existing installations with an unescaped bcrypt hash are also supported. The login code checks the raw value in `.env.local` when Next.js has expanded or truncated the value in `process.env`. You can pull the update and restart the development server without editing your current hash setting.

Image previews are generated with `sharp`. PDF previews use `pdftoppm` from Poppler. Video previews and HLS streams use FFmpeg. Install `poppler` and `ffmpeg` on Arch Linux. If a converter is unavailable or a file cannot be decoded, the archive keeps the original file and uses the appropriate fallback.

New uploads generate previews and HLS renditions automatically. Videos are transcoded into an H.264/AAC streaming copy, limited to 720p, with 9-second HLS target segments. The video bitrate is capped so ordinary segments stay close to 2 MB. HLS cuts are aligned to keyframes, so the segment size is approximate rather than an exact 2 MB byte boundary.

The original uploaded video is kept untouched. The Download button always serves that original as one complete file. HLS segments are only used by the online player.

The default upload limit is 10 GiB. Change `MAX_UPLOAD_BYTES` to the required number of bytes. For example, `2147483648` is 2 GiB.

## 5. Create the database tables

Load the values from `.env.local` into the current shell, then apply the schema:

```bash
set -a
source .env.local
set +a
psql "$DATABASE_URL" -f db/schema.sql
```

The schema creates the files, tags, and file-tag relationship tables. It also adds the `thumbnail_name` and `hls_ready` columns to existing databases. It can be run again safely.

Generate previews and HLS renditions for files already in the archive. Load the environment variables in the same terminal session before running the script:

```bash
set -a
source .env.local
set +a
npm run media:generate
```

The command scans existing records, extracts previews and transcodes eligible videos into HLS, then updates the corresponding metadata. It does not modify or re-encode the original files.

## 6. Start the application

For local development:

```bash
npm run dev
```

For development access from other devices on the same network:

```bash
npm run dev:lan
```

For normal use and performance testing, prefer the production server. It avoids the extra work performed by the Next.js development server:

```bash
npm run typecheck
npm run build
npm run start:lan
```

The LAN commands bind the server to `0.0.0.0`. Allow TCP port 3000 in the host firewall, then open `http://SERVER_LAN_IP:3000` from another device.

HLS segment metadata is cached in the server process, so PostgreSQL is not queried with the full catalogue query for every segment request. Original downloads continue to use the original uploaded file.

Open [http://localhost:3000/admin/login](http://localhost:3000/admin/login) and sign in with the email and password configured in `.env.local`.

After signing in, use `/admin` for the overview and `/admin/files` to manage the full archive. Each record can be edited at `/admin/files/<file-id>/edit`. Editing a filename changes the public and downloaded filename, while keeping the stored object and its checksum unchanged. Deleting a record removes its database entry, original object, thumbnail, and generated HLS directory.

## Storage layout

PostgreSQL stores file metadata and tag relationships. File contents are stored in the directory configured by `FILE_STORAGE_PATH`.

```text
ReimaginedLibrary/
├── db/schema.sql
├── scripts/hash-password.mjs
├── scripts/generate-thumbnails.ts
├── src/components/VideoPlayer.tsx
├── src/
│   ├── app/
│   ├── components/
│   └── lib/
├── storage/objects/
├── storage/thumbnails/
├── storage/hls/
├── .env.local
└── package.json
```

You can use an absolute path for `FILE_STORAGE_PATH` to place files on another disk or mounted volume:

```env
FILE_STORAGE_PATH="/mnt/archive/reimagined-library"
```

Make sure the user running Next.js can create and write files in that directory.

## Access and security

- Anyone can browse the archive and download every uploaded file.
- Only the configured administrator can sign in and upload files.
- There is no public account creation.
- Passwords are stored as bcrypt hashes, not plaintext.
- Session cookies are HTTP-only and use secure cookies in production.
- Files are stored outside the public web directory and served through a download route.
- Downloads are sent as attachments.

**Important:** This application is a public archive, not a private backup service. Every uploaded file can be downloaded by anyone who can reach the website. Do not upload personal documents, credentials, private backups, confidential material, or files you do not have permission to distribute.

For an internet-facing deployment, use HTTPS, keep Node.js and dependencies updated, protect administrator credentials, and configure your reverse proxy to allow the upload size and request duration you need.

## Backing up the archive

Back up both PostgreSQL and the file storage directory. The database alone does not contain the actual file contents.

Create a database dump:

```bash
pg_dump "$DATABASE_URL" --format=custom --file=reimagined-library.dump
```

Copy the complete storage directory, including originals, thumbnails, and HLS segments, to another disk or backup location:

```bash
rsync -a --info=progress2 ./storage/ /path/to/backup/reimagined-library-storage/
```

Keep the database dump and corresponding storage backup from the same point in time.

## Useful commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start development server |
| `npm run typecheck` | Check TypeScript types |
| `npm run build` | Create production build |
| `npm run start` | Start production server |
| `npm run media:generate` | Generate missing previews and HLS streams |
| `psql "$DATABASE_URL" -f db/schema.sql` | Create database tables |
| `pg_dump "$DATABASE_URL" --format=custom` | Back up PostgreSQL |

## License

Add a license before redistributing or modifying this project publicly.
