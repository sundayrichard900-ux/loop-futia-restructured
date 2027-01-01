-- Expand LOOP post media storage to accept common mobile image formats.
update storage.buckets
set allowed_mime_types = array[
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/avif',
  'image/gif'
],
file_size_limit = 15728640,
public = true
where id = 'loop-post-media';
