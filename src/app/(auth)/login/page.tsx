import { Suspense } from "react";
import AuthView from "@/components/auth-view";
import { safeNext } from "@/use-cases/safe-next";

/** `?next=` = trang cần quay lại sau khi đăng nhập (vd. link mời playlist). Đăng ký / quên mật khẩu là view khác của cùng AuthView. */
async function LoginView({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  return <AuthView initial="login" next={safeNext((await searchParams).next)} />;
}

export default function Login(props: PageProps<"/login">) {
  return <Suspense><LoginView searchParams={props.searchParams} /></Suspense>;
}
