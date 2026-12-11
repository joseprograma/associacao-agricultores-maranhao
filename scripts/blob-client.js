import { upload } from '@vercel/blob/client';

window.uploadToBlob = async function (file) {
  const ext = ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm' })[file.type];
  if (!ext) throw Error('Formato de arquivo inválido.');
  const blob = await upload(`media/${crypto.randomUUID()}.${ext}`, file, { access: 'public', handleUploadUrl: '/api/upload' });
  return { src: blob.url, type: file.type.startsWith('video/') ? 'video' : 'image' };
};
