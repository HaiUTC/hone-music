import AuthForm from "@/components/auth-form";
import { resetPassword } from "../actions";

export default function Reset() {
  return <AuthForm title="Set a new password" submit="Update password" action={resetPassword} email={false} />;
}
