import { useState } from "react"
import { useNavigate, useLocation, Link } from "react-router-dom"
import { z } from "zod"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useAuthStore } from "@/store/authStore"
import { api } from "@/lib/api"
import { getErrorMessage } from "@/lib/errorHandler"
import { GraduationCap, Loader2, ScrollText, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"

const loginSchema = z.object({
  email: z.string().email({ message: "Email không hợp lệ" }),
  password: z.string().min(8, { message: "Mật khẩu phải có ít nhất 8 ký tự" }),
})

type LoginFormValues = z.infer<typeof loginSchema>

export function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const setAuth = useAuthStore((state) => state.setAuth)
  const [isLoading, setIsLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")

  const { register, handleSubmit, formState: { errors } } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  })

  const onSubmit = async (data: LoginFormValues) => {
    setIsLoading(true)
    setErrorMsg("")
    try {
      // 1. Gọi API thật
      const response = await api.post("/auth/login", data)
      const { accessToken, refreshToken, user } = response.data

      // Kiểm tra tính hợp lệ của dữ liệu trước khi lưu theo góp ý của M2
      if (!accessToken || !refreshToken || !user || !['student', 'instructor', 'admin'].includes(user.role)) {
        throw new Error("Dữ liệu phản hồi từ server không hợp lệ")
      }

      // 2. Lưu vào Store (sẽ tự động persist vào localStorage theo cấu hình)
      setAuth(user, accessToken, refreshToken)

      // 3. Phân luồng theo Role từ API trả về (chữ thường)
      const returnTo = location.state?.from
      if (typeof returnTo === 'string' && /^\/courses\/[A-Za-z0-9_-]+$/.test(returnTo)) navigate(returnTo, { replace: true })
      else if (user.role === "admin") navigate("/admin/dashboard")
      else if (user.role === "instructor") navigate("/instructor/dashboard")
      else navigate("/student/dashboard")

    } catch (err: unknown) {
      // Dùng Helper để trích xuất câu báo lỗi chuẩn từ Backend
      setErrorMsg(getErrorMessage(err))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen w-full bg-white">
      {/* Cột trái: Branding / Logo (Ẩn trên điện thoại) */}
      <div className="hidden lg:flex flex-col justify-center items-center w-1/2 bg-blue-600 text-white p-12 relative overflow-hidden">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white via-transparent to-transparent bg-[length:20px_20px] animate-move-bg" />
        
        <div className="relative z-10 flex flex-col items-center text-center space-y-6">
          <div className="flex items-center gap-3 bg-white/10 p-4 rounded-2xl backdrop-blur-sm animate-float">
            <GraduationCap className="h-16 w-16" />
            <h1 className="text-5xl font-extrabold tracking-tight">EduTrack</h1>
          </div>
          <p className="text-xl text-blue-100 max-w-md leading-relaxed">
            Nền tảng học tập trực tuyến thông minh. Kết nối học viên và giảng viên mọi lúc, mọi nơi.
          </p>
        </div>
      </div>

      {/* Cột phải: Form đăng nhập */}
      <div className="flex flex-col justify-center items-center w-full lg:w-1/2 p-6 sm:p-12 bg-gray-50/50">
        <div className="w-full max-w-md space-y-8">
          
          <div className="flex lg:hidden items-center justify-center gap-2 text-blue-600 mb-8">
            <GraduationCap className="h-10 w-10" />
            <span className="text-3xl font-bold">EduTrack</span>
          </div>

          <Card className="border-0 shadow-xl bg-white/80 backdrop-blur-sm sm:border sm:bg-white">
            <CardHeader className="space-y-2 text-center pb-8">
              <CardTitle className="text-3xl font-bold tracking-tight text-gray-900">
                Chào mừng
              </CardTitle>
              <CardDescription className="text-base">
                Vui lòng đăng nhập vào tài khoản của bạn
              </CardDescription>
            </CardHeader>
            <form onSubmit={handleSubmit(onSubmit)}>
              <CardContent className="space-y-5">
                {errorMsg && (
                  <div className="p-3 text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg">
                    {errorMsg}
                  </div>
                )}
                <div className="space-y-2.5">
                  <Label htmlFor="email" className="text-gray-700 font-medium">Địa chỉ Email</Label>
                  <Input 
                    id="email" 
                    type="email" 
                    placeholder="student@example.com" 
                    className="h-11 bg-gray-50 focus-visible:ring-blue-600"
                    {...register("email")} 
                  />
                  {errors.email && <p className="text-sm text-red-500 font-medium">{errors.email.message}</p>}
                </div>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password" className="text-gray-700 font-medium">Mật khẩu</Label>
                    <a href="#" className="text-sm font-medium text-blue-600 hover:text-blue-500">
                      Quên mật khẩu?
                    </a>
                  </div>
                  <Input 
                    id="password" 
                    type="password" 
                    placeholder="••••••••"
                    className="h-11 bg-gray-50 focus-visible:ring-blue-600"
                    {...register("password")} 
                  />
                  {errors.password && <p className="text-sm text-red-500 font-medium">{errors.password.message}</p>}
                </div>
              </CardContent>
              <CardFooter className="flex flex-col space-y-4 pt-4 pb-6">
                <Button 
                  className="w-full h-11 text-base font-semibold bg-blue-600 hover:bg-blue-700 transition-all" 
                  type="submit" 
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Đang xác thực...
                    </>
                  ) : (
                    "Đăng nhập hệ thống"
                  )}
                </Button>
                <div className="text-center text-sm">
                  Chưa có tài khoản?{" "}
                  <Link to="/register" className="font-semibold text-blue-600 hover:text-blue-800 hover:underline">
                    Đăng ký ngay
                  </Link>
                </div>
              </CardFooter>
            </form>
          </Card>
          
          <div className="text-center text-sm text-gray-500">
            Bằng việc đăng nhập, bạn đồng ý với{" "}
            
            <Dialog>
              <DialogTrigger asChild>
                <button className="underline underline-offset-4 hover:text-blue-600 font-medium">Điều khoản</button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-xl font-bold">
                    <ScrollText className="w-5 h-5 text-blue-600" />
                    Điều Khoản Sử Dụng Nền Tảng EduTrack
                  </DialogTitle>
                  <DialogDescription>
                    Cập nhật lần cuối: Tháng 9 năm 2026
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 text-sm text-gray-700 leading-relaxed mt-4">
                  <h3 className="font-semibold text-gray-900">1. Chấp thuận điều khoản</h3>
                  <p>Khi truy cập và sử dụng hệ thống quản lý học tập EduTrack LMS, bạn đồng ý tuân thủ các quy định và điều kiện được nêu tại đây.</p>
                  <div className="mt-8 pt-4 border-t text-xs text-center text-gray-500">
                    Bản quyền © 2026 EduTrack LMS.
                  </div>
                </div>
              </DialogContent>
            </Dialog>

            {" "}và{" "}
            
            <Dialog>
              <DialogTrigger asChild>
                <button className="underline underline-offset-4 hover:text-blue-600 font-medium">Chính sách bảo mật</button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-xl font-bold">
                    <ShieldCheck className="w-5 h-5 text-blue-600" />
                    Chính Sách Bảo Mật Thông Tin
                  </DialogTitle>
                  <DialogDescription>
                    Cam kết bảo vệ dữ liệu của bạn an toàn tuyệt đối.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 text-sm text-gray-700 leading-relaxed mt-4">
                  <h3 className="font-semibold text-gray-900">1. Thu thập thông tin</h3>
                  <p>EduTrack LMS chỉ thu thập các thông tin cơ bản cần thiết phục vụ cho việc học tập.</p>
                  <div className="mt-8 pt-4 border-t text-xs text-center text-gray-500">
                    Bản quyền © 2026 EduTrack LMS.
                  </div>
                </div>
              </DialogContent>
            </Dialog>
            {" "}của chúng tôi.
          </div>
        </div>
      </div>
    </div>
  )
}
