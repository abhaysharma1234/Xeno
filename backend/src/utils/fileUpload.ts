import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { Request } from 'express';
import multer, { FileFilterCallback } from 'multer';
import { logger } from './logger';
import config from '../config';

// Define file upload directory
const UPLOAD_DIR = path.join(process.cwd(), 'uploads');

// Create uploads directory if it doesn't exist
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Configure storage
const storage = multer.diskStorage({
  destination: (req: Request, file: Express.Multer.File, cb: (error: Error | null, destination: string) => void) => {
    const uploadPath = path.join(UPLOAD_DIR, req.params.tenantId || 'common');
    
    // Create tenant-specific directory if it doesn't exist
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
    
    cb(null, uploadPath);
  },
  filename: (req: Request, file: Express.Multer.File, cb: (error: Error | null, filename: string) => void) => {
    const uniqueSuffix = `${Date.now()}-${uuidv4()}`;
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
  },
});

// Define file filter
const fileFilter = (
  req: Request,
  file: Express.Multer.File,
  cb: FileFilterCallback
) => {
  // Accept images only
  if (!file.originalname.match(/\.(jpg|jpeg|png|gif|webp)$/i)) {
    return cb(new Error('Only image files are allowed!'));
  }
  cb(null, true);
};

// Configure multer upload
const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
  },
});

// File upload middleware
export const uploadFile = upload.single('file');

export const uploadMultipleFiles = (fieldName: string, maxCount: number = 5) => {
  return upload.array(fieldName, maxCount);
};

// Delete file utility
export const deleteFile = (filePath: string): Promise<boolean> => {
  return new Promise((resolve) => {
    const fullPath = path.join(process.cwd(), filePath);
    
    // Check if file exists
    if (!fs.existsSync(fullPath)) {
      logger.warn(`File not found: ${fullPath}`);
      return resolve(false);
    }
    
    // Delete file
    fs.unlink(fullPath, (err) => {
      if (err) {
        logger.error(`Error deleting file: ${err.message}`, { filePath });
        return resolve(false);
      }
      logger.info(`File deleted: ${filePath}`);
      resolve(true);
    });
  });
};

// Get file URL
export const getFileUrl = (filePath: string): string | null => {
  if (!filePath) return null;
  
  // If it's already a full URL, return as is
  if (filePath.startsWith('http')) {
    return filePath;
  }
  
  // Construct full URL for local files
  const baseUrl = config.appUrl || 'http://localhost:5001';
  return `${baseUrl}/${filePath.replace(/\\/g, '/')}`;
};

// Clean up old files (to be run periodically)
export const cleanupOldFiles = async (days: number = 30): Promise<void> => {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000; // X days ago
  
  const deleteOldFiles = (dir: string) => {
    if (!fs.existsSync(dir)) return;
    
    const files = fs.readdirSync(dir);
    
    files.forEach((file) => {
      const filePath = path.join(dir, file);
      const stat = fs.statSync(filePath);
      
      if (stat.isDirectory()) {
        // Recursively check subdirectories
        deleteOldFiles(filePath);
        
        // Remove empty directories
        if (fs.readdirSync(filePath).length === 0) {
          fs.rmdirSync(filePath);
        }
      } else if (stat.mtime.getTime() < cutoff) {
        // Delete file if older than cutoff
        fs.unlinkSync(filePath);
        logger.info(`Deleted old file: ${filePath}`);
      }
    });
  };
  
  try {
    logger.info('Starting file cleanup...');
    deleteOldFiles(UPLOAD_DIR);
    logger.info('File cleanup completed');
  } catch (error) {
    logger.error('Error during file cleanup', { error });
  }
};

// Export upload directory path
export { UPLOAD_DIR };
