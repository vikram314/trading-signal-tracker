# Trading Signal Tracker

## Overview

Trading Signal Tracker is a full-stack web application that allows users to create and track trading signals using live Binance market prices.

## Features

- Create BUY and SELL trading signals
- Live Binance price integration
- Automatic status updates
- ROI calculation
- MongoDB data storage
- Auto refresh every 15 seconds
- Delete signals

## Tech Stack

### Frontend
- React
- Vite

### Backend
- Node.js
- Express.js

### Database
- MongoDB

### API
- Binance Public API

## API Endpoints

### Create Signal
POST /api/signals

### Get All Signals
GET /api/signals

### Get Signal By ID
GET /api/signals/:id

### Get Signal Status
GET /api/signals/:id/status

### Delete Signal
DELETE /api/signals/:id

## Validation Rules

### BUY Signal
- Stop Loss < Entry Price
- Target Price > Entry Price

### SELL Signal
- Stop Loss > Entry Price
- Target Price < Entry Price

## Setup

### Backend

```bash
cd backend
npm install
npm run dev
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

## Author

Vikram Kumar
