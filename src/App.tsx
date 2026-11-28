import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { AppProviders } from '@/app/providers'
import { GroupLayout } from '@/app/GroupLayout'
import { AuthGate } from '@/features/auth'
import { GroupsHome, GroupWorkspace } from '@/features/groups'
import { CourseDetailPage } from '@/pages/CourseDetailPage'
import { DashboardPage } from '@/pages/DashboardPage'
import { HomeRedirect } from '@/pages/HomeRedirect'
import { NakopCoursePage } from '@/pages/NakopCoursePage'
import { NakopPage } from '@/pages/NakopPage'
import { PlannerPage } from '@/pages/PlannerPage'
import { TodayPage } from '@/pages/TodayPage'

export default function App() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-slate-50 text-slate-900">
      <AppProviders>
        <BrowserRouter>
          <AuthGate>
            {(identity) => (
              <Routes>
                <Route path="/" element={<HomeRedirect identity={identity} />} />
                <Route path="/login" element={<HomeRedirect identity={identity} />} />
                <Route path="/today" element={<TodayPage identity={identity} />} />
                <Route path="/groups" element={<GroupsHome identity={identity} />} />
                <Route path="/g/:groupId" element={<GroupLayout identity={identity} />}>
                  <Route index element={<DashboardPage identity={identity} />} />
                  <Route path="courses" element={<GroupWorkspace identity={identity} />} />
                  <Route path="courses/:courseId" element={<CourseDetailPage identity={identity} />} />
                  <Route path="nakop" element={<NakopPage identity={identity} />} />
                  <Route path="nakop/:courseId" element={<NakopCoursePage identity={identity} />} />
                  <Route path="planner" element={<PlannerPage identity={identity} />} />
                </Route>
                <Route path="*" element={<HomeRedirect identity={identity} />} />
              </Routes>
            )}
          </AuthGate>
        </BrowserRouter>
      </AppProviders>
    </div>
  )
}
