export const freeOnly =
  'Chỉ dùng tài nguyên miễn phí. Không mua thêm lượt, bật thanh toán, thuê máy hoặc gọi API tính phí. Dừng và báo nếu chưa xác định được chi phí của thao tác tiếp theo.\n'

export const quotaMessage =
  'Firestore báo giới hạn tài nguyên. Đồng bộ tạm dừng. Thay đổi mới chưa được lưu. Thử lại sau trong Cài đặt.'

export function exhausted(error) {
  return ['resource-exhausted', 'firestore/resource-exhausted'].includes(
    error?.code,
  )
}

// The bridge may resend the same progress report with a different event ID.
// Preserve real changes, including a move between platforms or a new file.
export function duplicateSession(previous, next) {
  return (
    previous?.type === 'session' &&
    next.type === 'session' &&
    ['id', 'project', 'platform', 'os', 'agent', 'state', 'name'].every(
      (field) => previous[field] === next[field],
    ) &&
    JSON.stringify(previous.files || []) === JSON.stringify(next.files || [])
  )
}
