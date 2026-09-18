import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { z } from "zod"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useAuthStore, type Role } from "@/store/authStore"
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
  password: z.string().min(6, { message: "Mật khẩu phải có ít nhất 6 ký tự" }),
})

type LoginFormValues = z.infer<typeof loginSchema>

export function Login() {
  const navigate = useNavigate()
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
      await new Promise(resolve => setTimeout(resolve, 1200))
      
      let role: Role = "Student"
      if (data.email.includes("admin")) role = "Admin"
      if (data.email.includes("instructor")) role = "Instructor"

      const mockUser = { id: "1", name: "Nguyễn Văn A", email: data.email, role }
      setAuth(mockUser, "mock_jwt_token_123")

      if (role === "Admin") navigate("/admin/dashboard")
      else if (role === "Instructor") navigate("/instructor/dashboard")
      else navigate("/student/dashboard")

    } catch (err: any) {
      setErrorMsg(err.message || "Đăng nhập thất bại. Vui lòng thử lại.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen w-full bg-white">
      {/* Cột trái: Branding / Logo (Ẩn trên điện thoại) */}
      <div className="hidden lg:flex flex-col justify-center items-center w-1/2 bg-blue-600 text-white p-12 relative overflow-hidden">
        {/* Background Pattern mờ */}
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
          
          {/* Logo cho phiên bản Mobile */}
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
              <CardFooter className="pt-4 pb-6">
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
                  <p>Khi truy cập và sử dụng hệ thống quản lý học tập EduTrack LMS, bạn đồng ý tuân thủ các quy định và điều kiện được nêu tại đây. Nếu bạn không đồng ý với bất kỳ phần nào của điều khoản, vui lòng ngừng sử dụng hệ thống.</p>
                  
                  <h3 className="font-semibold text-gray-900">2. Tài khoản và Bảo mật</h3>
                  <p>Bạn chịu trách nhiệm bảo mật thông tin đăng nhập cá nhân (Email và Mật khẩu). Nghiêm cấm mọi hành vi chia sẻ tài khoản cho người khác sử dụng chung để trục lợi khóa học.</p>

                  <h3 className="font-semibold text-gray-900">3. Quyền Sở hữu trí tuệ</h3>
                  <p>Toàn bộ tài liệu giảng dạy, video, bài tập và mã nguồn nền tảng đều thuộc bản quyền của EduTrack và các Giảng viên đối tác. Bất kỳ hành vi sao chép, phát tán trái phép sẽ bị xử lý theo Luật Sở hữu trí tuệ Việt Nam.</p>

                  <h3 className="font-semibold text-gray-900">4. Trách nhiệm của Học viên</h3>
                  <p>Học viên cần tôn trọng giảng viên và các học viên khác trong quá trình thảo luận. Nghiêm cấm gian lận trong các bài kiểm tra (Quiz) trên hệ thống.</p>

                  <div className="mt-8 pt-4 border-t text-xs text-center text-gray-500">
                    Bản quyền © 2026 EduTrack LMS. Đã đăng ký bản quyền. <br/>
                    Sản phẩm thuộc Dự án Công nghệ thông tin - Đề tài 6.16.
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
                  <p>EduTrack LMS chỉ thu thập các thông tin cơ bản cần thiết phục vụ cho việc học tập bao gồm: Họ tên, Địa chỉ Email, Mã số sinh viên/giảng viên, và Lịch sử truy cập khóa học.</p>
                  
                  <h3 className="font-semibold text-gray-900">2. Mục đích sử dụng dữ liệu</h3>
                  <p>Dữ liệu của bạn được sử dụng để: Cấp chứng chỉ, theo dõi tiến độ học tập (Progress Tracking), cá nhân hóa trải nghiệm và gửi thông báo nhắc nhở làm bài tập.</p>

                  <h3 className="font-semibold text-gray-900">3. Bảo vệ dữ liệu</h3>
                  <p>Mật khẩu của bạn được mã hóa một chiều (hashing). Chúng tôi cam kết <strong>không mua bán, trao đổi</strong> dữ liệu cá nhân của học viên cho bất kỳ bên thứ ba nào vì mục đích thương mại.</p>

                  <h3 className="font-semibold text-gray-900">4. Quyền của người dùng</h3>
                  <p>Bạn có quyền yêu cầu trích xuất toàn bộ dữ liệu học tập của mình hoặc yêu cầu xóa vĩnh viễn tài khoản khỏi hệ thống bằng cách liên hệ với Quản trị viên (Admin).</p>

                  <div className="mt-8 pt-4 border-t text-xs text-center text-gray-500">
                    Bản quyền © 2026 EduTrack LMS. Đã đăng ký bản quyền. <br/>
                    EduTrack tuân thủ các tiêu chuẩn bảo mật dữ liệu giáo dục.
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
