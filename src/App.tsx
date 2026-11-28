import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthGate } from '@/features/auth'
import { GroupsHome, GroupWorkspace } from '@/features/groups'

export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <BrowserRouter>
        <AuthGate>
          {(identity) => (
            <Routes>
              <Route path="/" element={<Navigate to="/groups" replace />} />
              <Route path="/groups" element={<GroupsHome identity={identity} />} />
              <Route path="/g/:groupId" element={<GroupWorkspace identity={identity} />} />
              <Route path="*" element={<Navigate to="/groups" replace />} />
            </Routes>
          )}
        </AuthGate>
      </BrowserRouter>
    </div>
  )
}
