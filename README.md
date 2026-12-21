# Bus Booking Management System (React + Node.js + MongoDB)

## Requirements
- Node.js 18+
- MongoDB Community Server running locally, or a MongoDB Atlas connection string
- VS Code

## 1. Configure the backend
Open a terminal:
```powershell
cd backend
npm install
```
Copy `.env.example` to `.env` and set:
```env
MONGO_URI=mongodb://127.0.0.1:27017/bus_booking_db
JWT_SECRET=change_this_to_a_long_random_secret
PORT=5000
```
Start the backend:
```powershell
npm run dev
```
Backend runs at `http://localhost:5000`.

## 2. Configure the frontend
Open a second terminal:
```powershell
cd frontend
npm install
npm run dev
```
Open the URL shown by Vite (normally `http://localhost:5173`).

## 3. Create the first admin
Register through the app, then change that user's role to `admin` directly in MongoDB:
```javascript
use bus_booking_db
db.users.updateOne({ email: "your-email@example.com" }, { $set: { role: "admin" } })
```
Log out and log in again. Admin can create staff accounts from Staff Management.
For a demo, users can self-register with the `user` role. Staff accounts should be created by an admin.

## Included modules
- Dashboard overview: buses, bookings, users, staff and collected revenue
- Bus CRUD
- Booking CRUD/status updates and passenger details
- Staff management (admin-created staff accounts)
- User management
- Schedule CRUD and seat availability
- Payment records and booking payment status
- Daily booking and revenue reports
- MongoDB persistence, JWT authentication and role-based access

## Notes
- This is a student/demo starter project. Configure HTTPS, stronger validation, rate limiting,
  payment gateway integration and production secrets before real deployment.
- Payments are recorded as demo/manual payments; no real money is charged.
