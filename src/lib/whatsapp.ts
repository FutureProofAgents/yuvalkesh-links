// Every contact CTA opens WhatsApp. The prefilled text says which page the visitor came from.
export const whatsapp = (message: string) => `https://wa.me/972526414555?text=${encodeURIComponent(message)}`;
