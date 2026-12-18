const { v2: cloudinary } = require('cloudinary');
const fs = require('fs');
const path = require('path');

function isCloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
  });
}

/**
 * Upload a multer-saved local file to Cloudinary when configured,
 * or return the local `/uploads/<filename>` URL fallback.
 * @param {Express.Multer.File} file
 * @param {string} folder
 * @returns {Promise<{ url: string, publicId: string | null }>}
 */
async function uploadImage(file, folder = 'connectly') {
  if (!file) {
    return { url: '', publicId: null };
  }

  if (isCloudinaryConfigured()) {
    try {
      const result = await cloudinary.uploader.upload(file.path, {
        folder,
        resource_type: 'image',
        transformation: [{ quality: 'auto', fetch_format: 'auto' }]
      });
      // Remove local temp file after successful Cloudinary upload
      fs.unlink(file.path, () => {});
      return {
        url: result.secure_url,
        publicId: result.public_id
      };
    } catch (error) {
      // Remove temp file on failure and propagate error
      fs.unlink(file.path, () => {});
      throw error;
    }
  }

  const filename = path.basename(file.path);
  return {
    url: `/uploads/${filename}`,
    publicId: null
  };
}

/**
 * Delete a locally stored upload if the URL points to `/uploads/...`.
 * @param {string} imageUrl
 */
function deleteLocalImageIfNeeded(imageUrl) {
  if (!imageUrl || typeof imageUrl !== 'string') return;
  if (!imageUrl.startsWith('/uploads/')) return;

  const filename = path.basename(imageUrl);
  const fullPath = path.join(__dirname, '..', 'uploads', filename);
  fs.unlink(fullPath, () => {});
}

module.exports = {
  cloudinary,
  isCloudinaryConfigured,
  uploadImage,
  deleteLocalImageIfNeeded
};
