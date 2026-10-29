type DemoToastProps = {
  message: string
  id: number
}

export default function DemoToast({ message, id }: DemoToastProps) {
  if (!message) return null

  return (
    <div key={id} className="toast show" role="status" aria-live="polite">
      {message}
    </div>
  )
}
