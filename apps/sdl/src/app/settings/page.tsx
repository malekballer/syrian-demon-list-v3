import type { Metadata } from "next";
import { LiquidGlassSettings } from "@/components/LiquidGlass";

export const metadata: Metadata = {
  title: "Settings - Syrian Demon List",
  description: "Manage how Syrian Demon List looks in this browser.",
  robots: { index: false, follow: false },
};

export default function SettingsPage() {
  return (
    <main className="page-account">
      <div className="account-container">
        <div className="account-heading">
          <h1>Settings</h1>
        </div>
        <LiquidGlassSettings />
      </div>
    </main>
  );
}
