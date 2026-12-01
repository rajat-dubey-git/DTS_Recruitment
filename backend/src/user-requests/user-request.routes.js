import { Router } from 'express'
import { requireAuth, requireAdmin } from '../auth/auth.middleware.js'
import {
  createUserRequest,
  getUserRequestOptions,
  listUserRequests,
  updateUserRequest,
} from './user-request.controller.js'

const router = Router()

router.use(requireAuth)
router.get('/options', getUserRequestOptions)
router.get('/', listUserRequests)
router.post('/', createUserRequest)
router.patch('/:requestId', requireAdmin, updateUserRequest)

export default router
