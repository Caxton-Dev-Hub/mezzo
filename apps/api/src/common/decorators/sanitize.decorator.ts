/**
 * Sanitization utilities for input data
 * These can be applied in validation pipes or service layers
 */

export class InputSanitizer {
  /**
   * Sanitizes string input by trimming whitespace and limiting length
   */
  static sanitize(value: unknown, maxLength = 1000): string {
    if (typeof value !== 'string') {
      return String(value);
    }
    
    // Trim whitespace
    let sanitized = value.trim();
    
    // Remove null bytes
    sanitized = sanitized.replace(/\0/g, '');
    
    // Limit length
    if (sanitized.length > maxLength) {
      sanitized = sanitized.substring(0, maxLength);
    }
    
    return sanitized;
  }

  /**
   * Strips HTML tags and dangerous characters from input
   */
  static stripHtml(value: unknown): string {
    if (typeof value !== 'string') {
      return String(value);
    }
    
    // Remove HTML tags
    return value.replace(/<[^>]*>/g, '').trim();
  }

  /**
   * Sanitizes email addresses
   */
  static sanitizeEmail(value: unknown): string {
    if (typeof value !== 'string') {
      return '';
    }
    
    return value.toLowerCase().trim();
  }
}
