import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { v4 as uuidv4 } from 'uuid';
import { logger } from './logger';
import config from '../config';

// Promisify fs methods
const readFile = promisify(fs.readFile);
const writeFile = promisify(fs.writeFile);
const unlink = promisify(fs.unlink);
const mkdir = promisify(fs.mkdir);
const readdir = promisify(fs.readdir);
const stat = promisify(fs.stat);
const rmdir = promisify(fs.rmdir);

// Ensure directory exists
const ensureDir = async (dirPath: string): Promise<void> => {
  try {
    await mkdir(dirPath, { recursive: true });
  } catch (error: any) {
    if (error.code !== 'EEXIST') {
      throw error;
    }
  }
};

// Get file extension from filename or path
export const getFileExtension = (filename: string): string => {
  return path.extname(filename).toLowerCase().replace('.', '');
};

// Generate a unique filename with extension
export const generateUniqueFilename = (originalName: string, prefix = ''): string => {
  const ext = path.extname(originalName);
  const uniqueId = uuidv4();
  return `${prefix}${uniqueId}${ext}`;
};

// Save file to disk
export const saveFile = async (
  fileData: Buffer | string,
  filePath: string,
  options: { encoding?: BufferEncoding; mode?: number } = {}
): Promise<void> => {
  const dir = path.dirname(filePath);
  await ensureDir(dir);
  
  const { encoding = 'binary', mode = 0o666 } = options;
  
  try {
    await writeFile(filePath, fileData, { encoding, mode });
    logger.info(`File saved successfully: ${filePath}`);
  } catch (error) {
    logger.error(`Error saving file ${filePath}:`, error);
    throw new Error('Failed to save file');
  }
};

// Read file from disk
export const readFileContent = async (
  filePath: string,
  encoding: BufferEncoding = 'utf-8'
): Promise<string> => {
  try {
    return await readFile(filePath, { encoding });
  } catch (error) {
    logger.error(`Error reading file ${filePath}:`, error);
    throw new Error('Failed to read file');
  }
};

// Delete file from disk
export const deleteFile = async (filePath: string): Promise<boolean> => {
  try {
    await unlink(filePath);
    logger.info(`File deleted: ${filePath}`);
    return true;
  } catch (error: any) {
    if (error.code === 'ENOENT') {
      logger.warn(`File not found: ${filePath}`);
      return false;
    }
    logger.error(`Error deleting file ${filePath}:`, error);
    throw new Error('Failed to delete file');
  }
};

// Check if file exists
export const fileExists = async (filePath: string): Promise<boolean> => {
  try {
    await stat(filePath);
    return true;
  } catch (error: any) {
    if (error.code === 'ENOENT') {
      return false;
    }
    throw error;
  }
};

// Get file size in bytes
export const getFileSize = async (filePath: string): Promise<number> => {
  try {
    const stats = await stat(filePath);
    return stats.size;
  } catch (error) {
    logger.error(`Error getting file size for ${filePath}:`, error);
    throw new Error('Failed to get file size');
  }
};

// Get file MIME type based on extension
export const getMimeType = (filename: string): string => {
  const ext = getFileExtension(filename).toLowerCase();
  
  const mimeTypes: Record<string, string> = {
    // Images
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    
    // Documents
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    txt: 'text/plain',
    csv: 'text/csv',
    
    // Archives
    zip: 'application/zip',
    rar: 'application/x-rar-compressed',
    '7z': 'application/x-7z-compressed',
    tar: 'application/x-tar',
    gz: 'application/gzip',
    
    // Code
    js: 'application/javascript',
    json: 'application/json',
    html: 'text/html',
    css: 'text/css',
    
    // Default
    default: 'application/octet-stream',
  };
  
  return mimeTypes[ext] || mimeTypes.default;
};

// Get file info (size, type, etc.)
export const getFileInfo = async (filePath: string) => {
  try {
    const stats = await stat(filePath);
    const ext = path.extname(filePath).toLowerCase().replace('.', '');
    
    return {
      path: filePath,
      name: path.basename(filePath),
      extension: ext,
      size: stats.size,
      mimeType: getMimeType(filePath),
      createdAt: stats.birthtime,
      modifiedAt: stats.mtime,
    };
  } catch (error) {
    logger.error(`Error getting file info for ${filePath}:`, error);
    throw new Error('Failed to get file info');
  }
};

// List files in a directory
export const listFiles = async (
  dirPath: string,
  options: {
    recursive?: boolean;
    extensions?: string[];
    maxDepth?: number;
  } = {}
): Promise<string[]> => {
  const { recursive = false, extensions, maxDepth = 10 } = options;
  const files: string[] = [];

  const listFilesRecursive = async (currentPath: string, depth: number) => {
    if (depth > maxDepth) return;

    try {
      const entries = await readdir(currentPath, { withFileTypes: true });
      
      for (const entry of entries) {
        const fullPath = path.join(currentPath, entry.name);
        
        if (entry.isDirectory() && recursive) {
          await listFilesRecursive(fullPath, depth + 1);
        } else if (entry.isFile()) {
          if (!extensions || extensions.includes(getFileExtension(entry.name))) {
            files.push(fullPath);
          }
        }
      }
    } catch (error) {
      logger.error(`Error reading directory ${currentPath}:`, error);
      throw new Error(`Failed to read directory: ${currentPath}`);
    }
  };

  await listFilesRecursive(dirPath, 0);
  return files;
};

// Clean up directory (remove files older than specified days)
export const cleanupDirectory = async (
  dirPath: string,
  options: {
    daysToKeep?: number;
    extensions?: string[];
    dryRun?: boolean;
  } = {}
): Promise<{ total: number; removed: number; failed: number }> => {
  const { daysToKeep = 30, extensions, dryRun = false } = options;
  const cutoff = Date.now() - daysToKeep * 24 * 60 * 60 * 1000;
  
  let total = 0;
  let removed = 0;
  let failed = 0;

  try {
    const files = await listFiles(dirPath, { recursive: true, extensions });
    total = files.length;

    for (const file of files) {
      try {
        const stats = await stat(file);
        
        if (stats.mtime.getTime() < cutoff) {
          if (!dryRun) {
            await deleteFile(file);
          }
          removed++;
        }
      } catch (error) {
        logger.error(`Error processing file ${file}:`, error);
        failed++;
      }
    }
    
    return { total, removed, failed };
  } catch (error) {
    logger.error('Error during directory cleanup:', error);
    throw new Error('Failed to clean up directory');
  }
};

// Get public URL for a file
export const getPublicUrl = (filePath: string): string => {
  if (!filePath) return '';
  
  // If it's already a full URL, return as is
  if (filePath.startsWith('http')) {
    return filePath;
  }
  
  // Construct full URL for local files
  const baseUrl = config.appUrl || 'http://localhost:5001';
  const relativePath = path.relative(path.join(process.cwd(), 'public'), filePath);
  
  return `${baseUrl}/${relativePath.replace(/\\/g, '/')}`;
};
