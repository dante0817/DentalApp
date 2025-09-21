import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

/** Simple error boundary so crashes don’t blank the app */
class RootErrorBoundary extends React.Component {
  constructor(props){ super(props); this.state = { error: null } }
  static getDerivedStateFromError(error){ return { error } }
  componentDidCatch(error, info){ console.error('App crashed:', error, info) }
  render(){
    if (this.state.error) {
      return (
        <div className="max-w-xl mx-auto mt-10 card">
          <h1 className="text-lg font-semibold mb-2">Something went wrong</h1>
          <p className="text-sm text-gray-600 mb-4">
            {String(this.state.error?.message || this.state.error || 'Unknown error')}
          </p>
          <div className="flex gap-2">
            <button className="btn btn-primary" onClick={()=>location.reload()}>Reload</button>
            <button className="btn btn-outline" onClick={()=>this.setState({ error: null })}>Try to continue</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

const root = ReactDOM.createRoot(document.getElementById('root'))
root.render(
  <React.StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </React.StrictMode>
)
