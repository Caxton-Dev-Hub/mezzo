export async function generateQRCode(text: string): Promise<string> {
  const { toDataURL } = await import('qrcode');
  return toDataURL(text, {
    errorCorrectionLevel: 'H',
    type: 'image/png',
    width: 600,
    margin: 1,
    color: { dark: '#16241c', light: '#ffffff' },
  });
}
