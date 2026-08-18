import { RootLensApp } from "@/components/RootLensApp";

export const dynamic = "force-dynamic";

export default function Home() {
  return (
    <RootLensApp
      providers={{
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        exaConfigured: Boolean(process.env.EXA_API_KEY?.trim()),
      }}
    />
  );
}
