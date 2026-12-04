import AuthView from "@/components/auth-view";

export const metadata = { title: "Reset password", robots: { index: false } };

export default function Reset() {
  return <AuthView initial="reset" />;
}
