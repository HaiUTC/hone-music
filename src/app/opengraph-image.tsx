import { shareImage } from "@/infra/brand-image";
import { SITE_NAME, SITE_TAGLINE } from "@/infra/site";

export const alt = `${SITE_NAME} — ${SITE_TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return shareImage(SITE_NAME, SITE_TAGLINE);
}
