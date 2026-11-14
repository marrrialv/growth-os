import { Archivo_Black, DM_Serif_Display, Inter, Outfit, Playfair_Display, Space_Grotesk } from "next/font/google";

/** Extra slide fonts, self-hosted at build time. Not preloaded, so pages that don't use them don't pay for them. */
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap", preload: false });
const spaceGrotesk = Space_Grotesk({ subsets: ["latin"], variable: "--font-space-grotesk", display: "swap", preload: false });
const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit", display: "swap", preload: false });
const archivoBlack = Archivo_Black({ subsets: ["latin"], weight: "400", variable: "--font-archivo-black", display: "swap", preload: false });
const playfair = Playfair_Display({ subsets: ["latin"], variable: "--font-playfair", display: "swap", preload: false });
const dmSerif = DM_Serif_Display({ subsets: ["latin"], weight: "400", variable: "--font-dm-serif", display: "swap", preload: false });

export const slideFontVariables = [inter, spaceGrotesk, outfit, archivoBlack, playfair, dmSerif].map((f) => f.variable).join(" ");
