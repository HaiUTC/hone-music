import AuthDone from "@/components/auth-done";

export const metadata = { title: "Password updated", robots: { index: false } };

export default function PasswordUpdated() {
  return <AuthDone title="Password updated" text="Your password has been changed. You can close this tab and log in again." />;
}
