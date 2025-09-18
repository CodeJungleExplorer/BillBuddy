const express = require('express');
const crypto = require('crypto');

// Simple UUID generator function (alternative to uuid package)
function uuidv4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c == 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

const app = express();
app.use(express.json());

// In-memory database
const database = {
  users: new Map(),
  bills: new Map(),
  rewards: new Map()
};

// Models
class User {
  constructor(id, name, email) {
    this.id = id;
    this.name = name;
    this.email = email;
    this.createdAt = new Date();
  }
}

class Bill {
  constructor(userId, amount, dueDate, description = '') {
    this.id = uuidv4();
    this.userId = userId;
    this.amount = amount;
    this.dueDate = new Date(dueDate);
    this.description = description;
    this.paidDate = null;
    this.isPaid = false;
    this.createdAt = new Date();
  }

  markAsPaid(paymentDate = new Date()) {
    this.paidDate = paymentDate;
    this.isPaid = true;
    return this;
  }

  isPaidOnTime() {
    return this.isPaid && this.paidDate <= this.dueDate;
  }
}

class Reward {
  constructor(userId, type, value, reason) {
    this.id = uuidv4();
    this.userId = userId;
    this.type = type; // 'GIFT_CARD'
    this.value = value; // '$10 Amazon Gift Card'
    this.reason = reason;
    this.issuedAt = new Date();
    this.isRedeemed = false;
  }
}

// Service layer
class RewardService {
  static checkEligibilityAndIssueReward(userId) {
    const userBills = Array.from(database.bills.values())
      .filter(bill => bill.userId === userId && bill.isPaid)
      .sort((a, b) => b.paidDate - a.paidDate); // Most recent first

    if (userBills.length < 3) {
      return {
        eligible: false,
        reason: 'Need at least 3 paid bills to be eligible for rewards'
      };
    }

    const lastThreeBills = userBills.slice(0, 3);
    const allPaidOnTime = lastThreeBills.every(bill => bill.isPaidOnTime());

    if (!allPaidOnTime) {
      return {
        eligible: false,
        reason: 'Last 3 bills were not all paid on time'
      };
    }

    // Check if user already received a reward for these bills
    const existingReward = Array.from(database.rewards.values())
      .find(reward => 
        reward.userId === userId && 
        reward.reason.includes('on-time payment streak')
      );

    if (existingReward && this.isRewardForSameBills(existingReward, lastThreeBills)) {
      return {
        eligible: false,
        reason: 'Reward already issued for current payment streak'
      };
    }

    // Issue reward
    const reward = new Reward(
      userId,
      'GIFT_CARD',
      '$10 Amazon Gift Card',
      `Reward for 3 consecutive on-time bill payments`
    );

    database.rewards.set(reward.id, reward);

    return {
      eligible: true,
      reward: reward
    };
  }

  static isRewardForSameBills(reward, bills) {
    // Simple check - in a real system, you'd track which bills triggered each reward
    const rewardAge = new Date() - reward.issuedAt;
    const daysSinceReward = rewardAge / (1000 * 60 * 60 * 24);
    return daysSinceReward < 30; // Assume same bills if reward was issued within 30 days
  }
}

// API Routes

// Create a new user
app.post('/api/users', (req, res) => {
  try {
    const { name, email } = req.body;
    
    if (!name || !email) {
      return res.status(400).json({ error: 'Name and email are required' });
    }

    const userId = uuidv4();
    const user = new User(userId, name, email);
    database.users.set(userId, user);

    res.status(201).json({ message: 'User created successfully', user });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Create a new bill for a user
app.post('/api/users/:userId/bills', (req, res) => {
  try {
    const { userId } = req.params;
    const { amount, dueDate, description } = req.body;

    if (!database.users.has(userId)) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (!amount || !dueDate) {
      return res.status(400).json({ error: 'Amount and due date are required' });
    }

    const bill = new Bill(userId, amount, dueDate, description);
    database.bills.set(bill.id, bill);

    res.status(201).json({ message: 'Bill created successfully', bill });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Pay a bill
app.post('/api/bills/:billId/pay', (req, res) => {
  try {
    const { billId } = req.params;
    const { paymentDate } = req.body;

    const bill = database.bills.get(billId);
    if (!bill) {
      return res.status(404).json({ error: 'Bill not found' });
    }

    if (bill.isPaid) {
      return res.status(400).json({ error: 'Bill is already paid' });
    }

    const payment = paymentDate ? new Date(paymentDate) : new Date();
    bill.markAsPaid(payment);

    // Check for reward eligibility after payment
    const rewardResult = RewardService.checkEligibilityAndIssueReward(bill.userId);

    res.json({
      message: 'Bill paid successfully',
      bill,
      paidOnTime: bill.isPaidOnTime(),
      reward: rewardResult.eligible ? {
        message: 'Congratulations! You earned a reward!',
        reward: rewardResult.reward
      } : {
        message: rewardResult.reason,
        reward: null
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get user's bills
app.get('/api/users/:userId/bills', (req, res) => {
  try {
    const { userId } = req.params;

    if (!database.users.has(userId)) {
      return res.status(404).json({ error: 'User not found' });
    }

    const userBills = Array.from(database.bills.values())
      .filter(bill => bill.userId === userId)
      .sort((a, b) => b.createdAt - a.createdAt);

    res.json({ bills: userBills });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get user's rewards
app.get('/api/users/:userId/rewards', (req, res) => {
  try {
    const { userId } = req.params;

    if (!database.users.has(userId)) {
      return res.status(404).json({ error: 'User not found' });
    }

    const userRewards = Array.from(database.rewards.values())
      .filter(reward => reward.userId === userId)
      .sort((a, b) => b.issuedAt - a.issuedAt);

    res.json({ rewards: userRewards });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Check reward eligibility without issuing reward
app.get('/api/users/:userId/reward-eligibility', (req, res) => {
  try {
    const { userId } = req.params;

    if (!database.users.has(userId)) {
      return res.status(404).json({ error: 'User not found' });
    }

    const userBills = Array.from(database.bills.values())
      .filter(bill => bill.userId === userId && bill.isPaid)
      .sort((a, b) => b.paidDate - a.paidDate)
      .slice(0, 3);

    const eligibilityStatus = {
      totalPaidBills: userBills.length,
      lastThreeBills: userBills.map(bill => ({
        id: bill.id,
        amount: bill.amount,
        dueDate: bill.dueDate,
        paidDate: bill.paidDate,
        paidOnTime: bill.isPaidOnTime()
      })),
      eligible: userBills.length >= 3 && userBills.every(bill => bill.isPaidOnTime()),
      nextRewardRequirement: userBills.length < 3 
        ? `Need ${3 - userBills.length} more paid bills`
        : userBills.every(bill => bill.isPaidOnTime())
        ? 'Eligible for reward!'
        : 'Need all last 3 bills paid on time'
    };

    res.json(eligibilityStatus);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    timestamp: new Date(),
    stats: {
      totalUsers: database.users.size,
      totalBills: database.bills.size,
      totalRewards: database.rewards.size
    }
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Gift Card Reward System running on port ${PORT}`);
  console.log('\nAvailable endpoints:');
  console.log('POST /api/users - Create a new user');
  console.log('POST /api/users/:userId/bills - Create a bill for user');
  console.log('POST /api/bills/:billId/pay - Pay a bill');
  console.log('GET  /api/users/:userId/bills - Get user bills');
  console.log('GET  /api/users/:userId/rewards - Get user rewards');
  console.log('GET  /api/users/:userId/reward-eligibility - Check eligibility');
  console.log('GET  /api/health - Health check');
});

// Example usage function for testing
function createTestData() {
  console.log('\n--- Creating test data ---');
  
  // This would be called via API in real usage
  const testUser = new User('test-user-1', 'John Doe', 'john@example.com');
  database.users.set(testUser.id, testUser);
  
  // Create some bills
  const bill1 = new Bill(testUser.id, 100, new Date('2024-01-15'), 'Electricity Bill');
  const bill2 = new Bill(testUser.id, 75, new Date('2024-02-15'), 'Water Bill');
  const bill3 = new Bill(testUser.id, 50, new Date('2024-03-15'), 'Internet Bill');
  
  database.bills.set(bill1.id, bill1);
  database.bills.set(bill2.id, bill2);
  database.bills.set(bill3.id, bill3);
  
  // Pay bills on time
  bill1.markAsPaid(new Date('2024-01-14')); // On time
  bill2.markAsPaid(new Date('2024-02-15')); // On time (same day)
  bill3.markAsPaid(new Date('2024-03-16')); // Late
  
  console.log('Test data created. User ID:', testUser.id);
}


module.exports = app;