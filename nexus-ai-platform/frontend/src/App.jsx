import React, { Suspense, lazy } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './components/Layout'
import LoadingScreen from './components/ui/LoadingScreen'

const Dashboard   = lazy(() => import('./pages/Dashboard'))
const MapPage     = lazy(() => import('./pages/MapPage'))
const RouteOptimizer = lazy(() => import('./pages/RouteOptimizer'))
const Accessibility  = lazy(() => import('./pages/Accessibility'))
const Alerts         = lazy(() => import('./pages/Alerts'))
const AIAssistant    = lazy(() => import('./pages/AIAssistant'))
const Analytics      = lazy(() => import('./pages/Analytics'))

export default function App() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard"    element={<Dashboard />} />
          <Route path="map"          element={<MapPage />} />
          <Route path="routes"       element={<RouteOptimizer />} />
          <Route path="accessibility" element={<Accessibility />} />
          <Route path="alerts"       element={<Alerts />} />
          <Route path="assistant"    element={<AIAssistant />} />
          <Route path="analytics"    element={<Analytics />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
