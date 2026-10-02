import { useEffect, useState } from 'react'
import './App.css'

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
    <main className="app">
      <h1>United Theranostics</h1>
      <p className="status">{apiStatus}</p>

      <form onSubmit={addItem}>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Name"
        />
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description"
        />
        <button type="submit">Add</button>
      </form>

      {error && <p className="error">{error}</p>}

      <ul>
        {items.map((item) => (
          <li key={item._id}>
            <span>
              <strong>{item.name}</strong>
              {item.description ? ` — ${item.description}` : ''}
            </span>
            <button onClick={() => removeItem(item._id)}>Delete</button>
          </li>
        ))}
      </ul>
    </main>
  )
}

export default App
