use crate::error::ApiError;
use image::imageops::FilterType;
use image::{DynamicImage, ImageFormat, ImageReader, Limits};
use std::io::Cursor;

pub const MAX_UPLOAD_BYTES: usize = 5 * 1024 * 1024; // 5 MB
pub const MAX_INPUT_DIMENSION: u32 = 4096;
pub const MAX_OUTPUT_DIMENSION: u32 = 1600;
pub const MAX_DECODE_ALLOC_BYTES: u64 = 64 * 1024 * 1024; // 64 MiB anti-decompression-bomb cap

#[derive(Debug)]
pub struct SanitizedImage {
    pub bytes: Vec<u8>,
    pub content_type: &'static str,
    pub extension: &'static str,
    pub width: u32,
    pub height: u32,
}

/// Validates magic bytes, enforces decompression-bomb limits, resizes large photos,
/// strips all EXIF/ICC/comment metadata by re-encoding from raw RGB pixels, and outputs JPEG.
pub fn sanitize_image(raw_bytes: &[u8]) -> Result<SanitizedImage, ApiError> {
    if raw_bytes.is_empty() {
        return Err(ApiError::BadRequest(
            "Fotografija je prazna.".to_string(),
        ));
    }
    if raw_bytes.len() > MAX_UPLOAD_BYTES {
        return Err(ApiError::PayloadTooLarge(
            "Fotografija premašuje maksimalnu veličinu od 5 MB.".to_string(),
        ));
    }

    // 1. Inspect magic bytes — never trust client filename or Content-Type header
    let format = image::guess_format(raw_bytes).map_err(|_| {
        ApiError::BadRequest(
            "Nepodržan format datoteke. Dozvoljene su samo JPG, PNG i WebP slike.".to_string(),
        )
    })?;

    if !matches!(
        format,
        ImageFormat::Jpeg | ImageFormat::Png | ImageFormat::WebP
    ) {
        return Err(ApiError::BadRequest(
            "Dozvoljene su samo JPG, PNG i WebP slike.".to_string(),
        ));
    }

    // 2. Decode with strict memory & dimension limits against image bombs
    #[allow(clippy::field_reassign_with_default)]
    let mut limits = Limits::default();
    limits.max_image_width = Some(MAX_INPUT_DIMENSION);
    limits.max_image_height = Some(MAX_INPUT_DIMENSION);
    limits.max_alloc = Some(MAX_DECODE_ALLOC_BYTES);

    let mut reader = ImageReader::new(Cursor::new(raw_bytes));
    reader.set_format(format);
    reader.limits(limits);

    let decoded = reader.decode().map_err(|_| {
        ApiError::BadRequest(
            "Slika je oštećena ili premašuje maksimalnu rezoluciju (4096x4096).".to_string(),
        )
    })?;

    // 3. Downscale oversized images while preserving aspect ratio
    let resized = if decoded.width() > MAX_OUTPUT_DIMENSION
        || decoded.height() > MAX_OUTPUT_DIMENSION
    {
        decoded.resize(
            MAX_OUTPUT_DIMENSION,
            MAX_OUTPUT_DIMENSION,
            FilterType::Lanczos3,
        )
    } else {
        decoded
    };

    // 4. Convert to plain RGB8 and re-encode as clean JPEG (drops EXIF GPS/device tags completely)
    let rgb = resized.to_rgb8();
    let width = rgb.width();
    let height = rgb.height();

    let mut output = Vec::new();
    let mut cursor = Cursor::new(&mut output);
    DynamicImage::ImageRgb8(rgb)
        .write_to(&mut cursor, ImageFormat::Jpeg)
        .map_err(|_| ApiError::Upstream("Greška pri obradi fotografije.".to_string()))?;

    Ok(SanitizedImage {
        bytes: output,
        content_type: "image/jpeg",
        extension: "jpg",
        width,
        height,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgba, RgbaImage};

    #[test]
    fn rejects_spoofed_html_payload() {
        let fake_jpg = b"<html><script>alert('xss')</script></html>";
        let err = sanitize_image(fake_jpg).unwrap_err();
        assert!(matches!(err, ApiError::BadRequest(_)));
    }

    #[test]
    fn rejects_oversized_buffer() {
        let huge = vec![0u8; MAX_UPLOAD_BYTES + 1];
        let err = sanitize_image(&huge).unwrap_err();
        assert!(matches!(err, ApiError::PayloadTooLarge(_)));
    }

    #[test]
    fn sanitizes_rgba_png_and_strips_metadata() {
        // Create a valid 20x10 RGBA PNG in memory
        let mut img = RgbaImage::new(20, 10);
        for pixel in img.pixels_mut() {
            *pixel = Rgba([16, 185, 129, 255]);
        }
        let mut png_bytes = Vec::new();
        DynamicImage::ImageRgba8(img)
            .write_to(&mut Cursor::new(&mut png_bytes), ImageFormat::Png)
            .unwrap();

        let sanitized = sanitize_image(&png_bytes).unwrap();
        assert_eq!(sanitized.content_type, "image/jpeg");
        assert_eq!(sanitized.extension, "jpg");
        assert_eq!(sanitized.width, 20);
        assert_eq!(sanitized.height, 10);
        // Output starts with JPEG SOI marker (0xFF, 0xD8) and contains no EXIF APP1 header ("Exif\0\0")
        assert_eq!(&sanitized.bytes[..2], &[0xFF, 0xD8]);
        assert!(
            !sanitized.bytes.windows(6).any(|w| w == b"Exif\0\0"),
            "Sanitized JPEG must not contain EXIF metadata"
        );
    }
}
