import axios from 'axios'

export interface ApiErrorResponse {
  code: string
  message: string
  requestId?: string
}

export const getErrorMessage = (error: unknown): string => {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as ApiErrorResponse
    return data?.message || "Lỗi kết nối đến máy chủ"
  }
  
  if (error instanceof Error) {
    return error.message
  }
  
  return "Đã xảy ra lỗi không xác định"
}

export const getErrorCode = (error: unknown): string | undefined => {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as ApiErrorResponse
    return data?.code
  }
  return undefined
}
