import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'

const API = '/api/items'

function App() {
  const [items, setItems] = useState([])
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [apiStatus, setApiStatus] = useState('checking...')
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then(() => setApiStatus('API connected'))
      .catch(() => setApiStatus('API unreachable'))
    loadItems()
  }, [])

  function loadItems() {
    fetch(API)
      .then((r) => r.json())
      .then(setItems)
      .catch(() => setError('Failed to load items'))
  }

  async function addItem(e) {
    e.preventDefault()
    if (!name.trim()) return
    const res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description }),
    })
    if (res.ok) {
      setName('')
      setDescription('')
      loadItems()
    }
  }

  async function removeItem(id) {
    await fetch(`${API}/${id}`, { method: 'DELETE' })
    loadItems()
  }

  return (
    <main className="mx-auto max-w-xl px-5 py-10">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">United Theranostics</h1>
        <Badge variant={apiStatus === 'API connected' ? 'default' : 'secondary'}>
          {apiStatus}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New item</CardTitle>
          <CardDescription>Saved to MongoDB Atlas through the Express API</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={addItem} className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name"
            />
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Description"
            />
            <Button type="submit">Add</Button>
          </form>

          {error && <p className="mt-3 text-sm text-destructive">{error}</p>}

          <ul className="mt-4 space-y-2">
            {items.map((item) => (
              <li
                key={item._id}
                className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
              >
                <span>
                  <strong>{item.name}</strong>
                  {item.description ? ` — ${item.description}` : ''}
                </span>
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => removeItem(item._id)}
                >
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </main>
  )
}

export default App
