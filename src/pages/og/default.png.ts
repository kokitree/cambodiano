import { SITE } from "../../config";
import { renderOg } from "../../utils/og";

export async function GET() {
  const png = await renderOg({ title: SITE.title, subtitle: `${SITE.tagline}. ${SITE.description}.` });
  return new Response(png, { headers: { "Content-Type": "image/png" } });
}
