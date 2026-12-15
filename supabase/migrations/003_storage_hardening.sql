-- 003_storage_hardening.sql
-- Hardens the `report-photos` Storage bucket:
--   - Max file size: 5 MB
--   - Allowed MIME types: image/jpeg, image/png, image/webp
--   - User-scoped upload folder: <auth.uid()>/<filename>
--   - Prevents overwriting/deleting other users' photos

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'report-photos',
  'report-photos',
  true,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "Allow public uploads" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users upload to own folder" ON storage.objects;
DROP POLICY IF EXISTS "Public can view report photos" ON storage.objects;
DROP POLICY IF EXISTS "Owners and moderators can delete report photos" ON storage.objects;

-- Anyone can view approved report photos via public bucket URLs
CREATE POLICY "Public can view report photos"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'report-photos');

-- Authenticated users (including anonymous sessions) may only upload inside `<auth.uid()>/...`
-- Note: If you deploy the Rust Security Gateway (`rust-api`) and want to enforce EXIF stripping
-- exclusively server-side, you can drop this INSERT policy so only service_role uploads photos.
CREATE POLICY "Authenticated users upload to own folder"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'report-photos'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- Owners may clean up their own rolled-back photos; moderators/admins may delete rejected content
CREATE POLICY "Owners and moderators can delete report photos"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'report-photos'
    AND (
      (storage.foldername(name))[1] = auth.uid()::text
      OR public.is_moderator()
    )
  );
