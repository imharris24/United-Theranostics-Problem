import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

function App() {
  const [api, setApi] = useState({ state: 'checking', version: '' })

  useEffect(() => {
    let cancelled = false

    fetch('/api/health')
      .then((r) => r.json())
      .then((payload) => {
        if (cancelled) return
        setApi({
          state: payload?.success ? 'connected' : 'error',
          version: payload?.data?.version ?? '',
        })
      })
      .catch(() => {
        if (cancelled) return
        setApi({ state: 'unreachable', version: '' })
      })

    return () => {
      cancelled = true
    }
  }, [])

  const connected = api.state === 'connected'
  const label =
    api.state === 'checking'
      ? 'Checking API...'
      : connected
        ? `API connected · v${api.version}`
        : 'API unreachable'

  return (
    <main className="mx-auto max-w-xl px-5 py-10">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">United Theranostics</h1>
        <Badge variant={connected ? 'default' : 'secondary'}>{label}</Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>UT Scheduling</CardTitle>
          <CardDescription>
            Scheduling application shell is being built out.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Authentication, availability grids, the KPass builder and the
            scheduling engine arrive in the next phases.
          </p>
        </CardContent>
      </Card>
    </main>
  )
}

export default App
