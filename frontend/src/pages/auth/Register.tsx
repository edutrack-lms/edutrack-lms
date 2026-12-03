import { AuthFrame } from "@/components/design/AuthFrame";
import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { api } from "@/lib/api";
import { getErrorMessage, getErrorCode } from "@/lib/errorHandler";
import { GraduationCap, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const registerSchema = z
  .object({
    name: z.string().min(2, { message: "Họ và tên phải có ít nhất 2 ký tự" }),
    email: z.string().email({ message: "Email không hợp lệ" }),
    password: z
      .string()
      .min(8, { message: "Mật khẩu phải có ít nhất 8 ký tự" }),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp",
    path: ["confirmPassword"],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export function Register() {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (data: RegisterFormValues) => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      // 1. Gọi API đăng ký
      await api.post("/auth/register", {
        name: data.name,
        email: data.email,
        password: data.password,
      });

      // 2. Chuyển hướng sang trang đăng nhập sau khi đăng ký thành công
      navigate("/login");
    } catch (err: unknown) {
      // Kiểm tra mã lỗi 409 Email đã tồn tại
      const code = getErrorCode(err);
      if (code === "AUTH_EMAIL_EXISTS") {
        setErrorMsg("Email này đã được sử dụng. Vui lòng chọn email khác.");
      } else {
        setErrorMsg(getErrorMessage(err));
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthFrame>
      <Card className="w-full max-w-md border-0 shadow-xl bg-white">
        <CardHeader className="space-y-2 text-center pb-6">
          <div className="flex justify-center mb-4">
            <div className="flex items-center gap-2 text-blue-600">
              <GraduationCap className="h-10 w-10" />
              <span className="text-3xl font-bold">EduTrack</span>
            </div>
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight text-gray-900">
            <h1>Tạo tài khoản mới</h1>
          </CardTitle>
          <CardDescription>
            Đăng ký để trải nghiệm nền tảng học tập
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit(onSubmit)}>
          <CardContent className="space-y-4">
            {errorMsg && (
              <div className="p-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg">
                {errorMsg}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="name" className="text-gray-700 font-medium">
                Họ và tên
              </Label>
              <Input
                id="name"
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? "name-error" : undefined}
                placeholder="Nguyễn Văn A"
                className="bg-gray-50 focus-visible:ring-blue-600"
                {...register("name")}
              />
              {errors.name && (
                <p id="name-error" className="text-sm text-red-500">
                  {errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="email" className="text-gray-700 font-medium">
                Địa chỉ Email
              </Label>
              <Input
                id="email"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "email-error" : undefined}
                type="email"
                placeholder="student@example.com"
                className="bg-gray-50 focus-visible:ring-blue-600"
                {...register("email")}
              />
              {errors.email && (
                <p id="email-error" className="text-sm text-red-500">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-gray-700 font-medium">
                Mật khẩu
              </Label>
              <Input
                id="password"
                aria-invalid={Boolean(errors.password)}
                aria-describedby={
                  errors.password ? "password-error" : undefined
                }
                type="password"
                placeholder="••••••••"
                className="bg-gray-50 focus-visible:ring-blue-600"
                {...register("password")}
              />
              {errors.password && (
                <p id="password-error" className="text-sm text-red-500">
                  {errors.password.message}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="confirmPassword"
                className="text-gray-700 font-medium"
              >
                Xác nhận mật khẩu
              </Label>
              <Input
                id="confirmPassword"
                aria-invalid={Boolean(errors.confirmPassword)}
                aria-describedby={
                  errors.confirmPassword ? "confirmPassword-error" : undefined
                }
                type="password"
                placeholder="••••••••"
                className="bg-gray-50 focus-visible:ring-blue-600"
                {...register("confirmPassword")}
              />
              {errors.confirmPassword && (
                <p id="confirmPassword-error" className="text-sm text-red-500">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>
          </CardContent>
          <CardFooter className="flex flex-col space-y-4 pt-2 pb-6">
            <Button
              className="w-full h-11 text-base font-semibold bg-blue-600 hover:bg-blue-700 transition-all"
              type="submit"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                  Đang xử lý...
                </>
              ) : (
                "Đăng ký tài khoản"
              )}
            </Button>
            <div className="text-center text-sm">
              Đã có tài khoản?{" "}
              <Link
                to="/login"
                className="font-semibold text-blue-600 hover:text-blue-800 hover:underline"
              >
                Đăng nhập ngay
              </Link>
            </div>
          </CardFooter>
        </form>
      </Card>
    </AuthFrame>
  );
}
