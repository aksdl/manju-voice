// Reports which optional features have keys set on the server.
// Never returns the keys themselves.

export const dynamic = "force-dynamic"; // read env at request time, not at build time

function isSet(name: string): boolean {
  const value = process.env[name];
  return typeof value === "string" && value.trim() !== "";
}

export function GET() {
  const azure =
    isSet("AZURE_OPENAI_API_KEY") && isSet("AZURE_OPENAI_ENDPOINT") && isSet("AZURE_OPENAI_DEPLOYMENT");
  const openai = isSet("OPENAI_API_KEY");

  return Response.json({
    llm: azure || openai,
    sarvam: isSet("SARVAM_API_KEY"),
  });
}
