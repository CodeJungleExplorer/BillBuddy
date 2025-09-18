# Gift Card Reward Backend System

A Node.js backend system that automatically rewards users with gift cards when they pay their last 3 bills on time.

## Features

- User management with bill tracking
- Automatic reward detection for on-time payments
- RESTful API for all operations
- In-memory database for quick testing
- Clean architecture with proper error handling

## API Endpoints

### Users
- `POST /api/users` - Create a new user
- `GET /api/users/:userId/bills` - Get user's bills
- `GET /api/users/:userId/rewards` - Get user's rewards
- `GET /api/users/:userId/reward-eligibility` - Check reward eligibility

### Bills
- `POST /api/users/:userId/bills` - Create a bill for user
- `POST /api/bills/:billId/pay` - Pay a bill

### System
- `GET /api/health` - Health check

## How It Works

1. Users can have multiple bills with due dates
2. When a bill is paid on or before its due date, it's marked as "paid on time"
3. When a user pays their 3rd consecutive bill on time, they automatically receive a "$10 Amazon Gift Card" reward
4. The system prevents duplicate rewards for the same payment streak

## Testing

Use the included `test.http` file with VS Code REST Client extension, or test with curl/Postman.
