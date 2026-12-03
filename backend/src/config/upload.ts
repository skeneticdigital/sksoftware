import multer from 'multer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOADS_ROOT = process.env.VERCEL
  ? '/tmp/sksoftware-uploads'
  : path.resolve(__dirname, '../../uploads');
fs.mkdirSync(path.join(UPLOADS_ROOT, 'photos'), { recursive: true });
fs.mkdirSync(path.join(UPLOADS_ROOT, 'questions'), { recursive: true });
fs.mkdirSync(path.join(UPLOADS_ROOT, 'company'), { recursive: true });
fs.mkdirSync(path.join(UPLOADS_ROOT, 'imports'), { recursive: true });

function makeStorage(subDir: string) {
  return multer.diskStorage({
    destination: (_req, _file, cb) => {
      const dest = path.join(UPLOADS_ROOT, subDir);
      fs.mkdirSync(dest, { recursive: true });
      cb(null, dest);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      cb(null, safeName);
    },
  });
}

export const uploadPhoto = multer({
  storage: makeStorage('photos'),
  limits: { fileSize: 5 * 1024 * 1024 },
});

export const uploadQuestionImage = multer({
  storage: makeStorage('questions'),
  limits: { fileSize: 5 * 1024 * 1024 },
});

export const uploadCompanyLogo = multer({
  storage: makeStorage('company'),
  limits: { fileSize: 5 * 1024 * 1024 },
});

export const uploadImportFile = multer({
  storage: makeStorage('imports'),
  limits: { fileSize: 15 * 1024 * 1024 },
});
