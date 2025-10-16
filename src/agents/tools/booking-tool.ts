import mysql from 'mysql2/promise';
import { v4 as uuidv4 } from 'uuid';

class BookingTool {
  private dbConnection: mysql.Connection;

  constructor() {
    this.initializeDatabaseConnection();
  }

  private async initializeDatabaseConnection() {
    try {
      this.dbConnection = await mysql.createConnection({
        host: 'localhost',
        user: 'root', // Replace with your MySQL username
        password: 'S@msun2204', // Replace with your MySQL password
        database: 'appointments',
      });
      console.log('Connected to MySQL database.');
    } catch (error) {
      console.error('Failed to connect to MySQL database:', error);
    }
  }

  public async createBooking(
    name: string,
    email: string,
    date: string,
    time: string,
    status: 'booked' | 'cancelled'
  ): Promise<void> {
    const bookingId = uuidv4();
    const createdAt = new Date();
    const updatedAt = new Date();

    const query = `INSERT INTO appointments (bookingId, name, email, date, time, status, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`;
    const values = [
      bookingId,
      name,
      email,
      date,
      time,
      status,
      createdAt,
      updatedAt,
    ];

    try {
      await this.dbConnection.execute(query, values);
      console.log('Booking created successfully.');
    } catch (error) {
      console.error('Failed to create booking:', error);
    }
  }
}

export default BookingTool;