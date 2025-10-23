// =========================
// 📚 Library Service (Enhanced)
// =========================
import express from "express";
import mysql from "mysql2/promise";
import cors from "cors";
import dotenv from "dotenv";
import axios from "axios";

dotenv.config();
const app = express();

// CORS configuration
app.use(cors());

app.use(express.json());

// Service URLs with environment variables
const STUDENT_SERVICE_URL = process.env.STUDENT_SERVICE_URL || "http://localhost:5001";
const BOOK_SERVICE_URL = process.env.BOOK_SERVICE_URL || "http://localhost:5002";

// =========================
// MySQL Connection Setup with Connection Pool
// =========================
const createPool = () => {
  return mysql.createPool({
    host: process.env.DB_HOST || "localhost",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    port: process.env.DB_PORT || 3306,
    database: process.env.DB_NAME || "library_db",
    connectionLimit: 10,
    acquireTimeout: 60000,
    timeout: 60000,
  });
};

const pool = createPool();

// =========================
// Initialize DB and Table
// =========================
const initDB = async () => {
  let conn;
  try {
    conn = await mysql.createConnection({
      host: process.env.DB_HOST || "localhost",
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
      port: process.env.DB_PORT || 3306,
    });

    const dbName = process.env.DB_NAME || "library_db";

    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\`;`);
    await conn.query(`USE \`${dbName}\`;`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS libraries (
        id INT AUTO_INCREMENT PRIMARY KEY,
        student_id INT NOT NULL,
        book_id INT NOT NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_student_id (student_id),
        INDEX idx_book_id (book_id),
        INDEX idx_dates (start_date, end_date)
      );
    `);

    console.log(`✅ Database '${dbName}' and table 'libraries' ready.`);
  } catch (error) {
    console.error("❌ Database initialization error:", error);
    throw error;
  } finally {
    if (conn) await conn.end();
  }
};

// =========================
// Helper: Fetch all students and books with error handling
// =========================
const fetchStudentsAndBooks = async () => {
  try {
    const [studentsRes, booksRes] = await Promise.all([
      axios.get(`${STUDENT_SERVICE_URL}/api/students`, { timeout: 5000 }),
      axios.get(`${BOOK_SERVICE_URL}/api/books`, { timeout: 5000 })
    ]);

    const studentMap = {};
    studentsRes.data.forEach(s => { 
      studentMap[s.id || s._id] = s.name; 
    });

    const bookMap = {};
    booksRes.data.forEach(b => { 
      bookMap[b.id || b._id] = b.title || b.name; 
    });

    return { studentMap, bookMap };
  } catch (error) {
    console.error("❌ Error fetching students/books:", error.message);
    // Return empty maps instead of failing completely
    return { studentMap: {}, bookMap: {} };
  }
};

// =========================
// Utility: Safe date validation
// =========================
const validateDates = (startDate, endDate) => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const today = new Date();
  
  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    return { valid: false, error: "Invalid date format" };
  }
  
  if (start >= end) {
    return { valid: false, error: "End date must be after start date" };
  }
  
  if (start < today.setHours(0, 0, 0, 0)) {
    return { valid: false, error: "Start date cannot be in the past" };
  }
  
  return { valid: true };
};

// =========================
// Routes
// =========================

// GET all libraries with student & book names
app.get("/api/libraries", async (req, res) => {
  let connection;
  try {
    const { studentMap, bookMap } = await fetchStudentsAndBooks();
    connection = await pool.getConnection();
    
    const [rows] = await connection.execute(
      'SELECT * FROM libraries ORDER BY created_at DESC'
    );

    const enriched = rows.map(library => ({
      _id: library.id,
      id: library.id,
      studentId: library.student_id,
      studentName: studentMap[library.student_id] || "Unknown Student",
      bookId: library.book_id,
      bookName: bookMap[library.book_id] || "Unknown Book",
      startDate: library.start_date,
      endDate: library.end_date,
      createdAt: library.created_at
    }));

    res.json(enriched);
  } catch (error) {
    console.error("❌ Get libraries error:", error);
    res.status(500).json({ error: "Failed to fetch libraries" });
  } finally {
    if (connection) connection.release();
  }
});

// POST new library entry
app.post("/api/libraries", async (req, res) => {
  let connection;
  try {
    const { studentId, bookId, startDate, endDate } = req.body;
    
    // Validation
    if (!studentId || !bookId || !startDate || !endDate) {
      return res.status(400).json({ error: "All fields are required" });
    }

    const dateValidation = validateDates(startDate, endDate);
    if (!dateValidation.valid) {
      return res.status(400).json({ error: dateValidation.error });
    }

    const { studentMap, bookMap } = await fetchStudentsAndBooks();
    if (!studentMap[studentId]) {
      return res.status(404).json({ error: "Student not found" });
    }
    if (!bookMap[bookId]) {
      return res.status(404).json({ error: "Book not found" });
    }

    connection = await pool.getConnection();
    const [result] = await connection.execute(
      'INSERT INTO libraries (student_id, book_id, start_date, end_date) VALUES (?, ?, ?, ?)',
      [studentId, bookId, new Date(startDate), new Date(endDate)]
    );

    res.status(201).json({
      _id: result.insertId,
      id: result.insertId,
      studentId,
      studentName: studentMap[studentId],
      bookId,
      bookName: bookMap[bookId],
      startDate,
      endDate,
      message: "✅ Library record created successfully"
    });
  } catch (error) {
    console.error("❌ Create library error:", error);
    res.status(500).json({ error: "Failed to create library record" });
  } finally {
    if (connection) connection.release();
  }
});

// PUT update library entry
app.put("/api/libraries/:id", async (req, res) => {
  let connection;
  try {
    const { studentId, bookId, startDate, endDate } = req.body;
    
    if (!studentId || !bookId || !startDate || !endDate) {
      return res.status(400).json({ error: "All fields are required" });
    }

    const dateValidation = validateDates(startDate, endDate);
    if (!dateValidation.valid) {
      return res.status(400).json({ error: dateValidation.error });
    }

    const { studentMap, bookMap } = await fetchStudentsAndBooks();
    if (!studentMap[studentId]) {
      return res.status(404).json({ error: "Student not found" });
    }
    if (!bookMap[bookId]) {
      return res.status(404).json({ error: "Book not found" });
    }

    connection = await pool.getConnection();
    const [existing] = await connection.execute(
      'SELECT * FROM libraries WHERE id = ?', 
      [req.params.id]
    );
    
    if (existing.length === 0) {
      return res.status(404).json({ error: "Library record not found" });
    }

    await connection.execute(
      'UPDATE libraries SET student_id = ?, book_id = ?, start_date = ?, end_date = ? WHERE id = ?',
      [studentId, bookId, new Date(startDate), new Date(endDate), req.params.id]
    );

    res.json({
      _id: parseInt(req.params.id),
      id: parseInt(req.params.id),
      studentId,
      studentName: studentMap[studentId],
      bookId,
      bookName: bookMap[bookId],
      startDate,
      endDate,
      message: "✅ Library record updated successfully"
    });
  } catch (error) {
    console.error("❌ Update library error:", error);
    res.status(500).json({ error: "Failed to update library record" });
  } finally {
    if (connection) connection.release();
  }
});

// DELETE library entry
app.delete("/api/libraries/:id", async (req, res) => {
  let connection;
  try {
    connection = await pool.getConnection();
    const [result] = await connection.execute(
      'DELETE FROM libraries WHERE id = ?', 
      [req.params.id]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Library record not found" });
    }

    res.json({ message: "✅ Library record deleted successfully" });
  } catch (error) {
    console.error("❌ Delete library error:", error);
    res.status(500).json({ error: "Failed to delete library record" });
  } finally {
    if (connection) connection.release();
  }
});

// GET all students (for frontend select)
app.get("/api/library/students", async (req, res) => {
  try {
    const response = await axios.get(`${STUDENT_SERVICE_URL}/api/students`);
    const students = response.data.map(s => ({ 
      id: s.id || s._id, 
      name: s.name 
    }));
    res.json(students);
  } catch (error) {
    console.error("❌ Failed to fetch students:", error.message);
    res.status(500).json({ error: "Failed to fetch student names" });
  }
});

// GET all books (for frontend select)
app.get("/api/library/books", async (req, res) => {
  try {
    const response = await axios.get(`${BOOK_SERVICE_URL}/api/books`);
    const books = response.data.map(b => ({ 
      id: b.id || b._id, 
      title: b.title || b.name 
    }));
    res.json(books);
  } catch (error) {
    console.error("❌ Failed to fetch books:", error.message);
    res.status(500).json({ error: "Failed to fetch book names" });
  }
});

// Health check endpoint
app.get("/health", async (req, res) => {
  try {
    const connection = await pool.getConnection();
    await connection.execute('SELECT 1');
    connection.release();
    
    res.json({ 
      status: "✅ Library Service is healthy",
      database: "Connected",
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(503).json({ 
      status: "❌ Service unhealthy",
      database: "Disconnected",
      error: error.message 
    });
  }
});

// =========================
// Start Server
// =========================
const PORT = process.env.PORT || 5003;

initDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`🏛️ Library Service running on port ${PORT}`);
      console.log(`📚 Student Service: ${STUDENT_SERVICE_URL}`);
      console.log(`📚 Book Service: ${BOOK_SERVICE_URL}`);
    });
  })
  .catch(error => {
    console.error("❌ Failed to start server:", error);
    process.exit(1);
  });








// // =========================
// // 📚 Library Service (Enhanced)
// // =========================
// import express from "express";
// import mysql from "mysql2/promise";
// import cors from "cors";
// import dotenv from "dotenv";
// import axios from "axios";

// dotenv.config();
// const app = express();

// // CORS configuration
// app.use(cors());

// app.use(express.json());

// // Service URLs with environment variables
// const STUDENT_SERVICE_URL = process.env.STUDENT_SERVICE_URL || "http://localhost:5001";
// const BOOK_SERVICE_URL = process.env.BOOK_SERVICE_URL || "http://localhost:5002";

// // =========================
// // MySQL Connection Setup with Connection Pool
// // =========================
// const createPool = () => {
//   return mysql.createPool({
//     host: process.env.DB_HOST || "localhost",
//     user: process.env.DB_USER || "root",
//     password: process.env.DB_PASSWORD || "",
//     port: process.env.DB_PORT || 3306,
//     database: process.env.DB_NAME || "library_db",
//     connectionLimit: 10,
//     acquireTimeout: 60000,
//     timeout: 60000,
//   });
// };

// const pool = createPool();

// // =========================
// // Initialize DB and Table
// // =========================
// const initDB = async () => {
//   let conn;
//   try {
//     conn = await mysql.createConnection({
//       host: process.env.DB_HOST || "localhost",
//       user: process.env.DB_USER || "root",
//       password: process.env.DB_PASSWORD || "",
//       port: process.env.DB_PORT || 3306,
//     });

//     const dbName = process.env.DB_NAME || "library_db";

//     await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\`;`);
//     await conn.query(`USE \`${dbName}\`;`);

//     await conn.query(`
//       CREATE TABLE IF NOT EXISTS libraries (
//         id INT AUTO_INCREMENT PRIMARY KEY,
//         student_id INT NOT NULL,
//         book_id INT NOT NULL,
//         start_date DATE NOT NULL,
//         end_date DATE NOT NULL,
//         created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//         INDEX idx_student_id (student_id),
//         INDEX idx_book_id (book_id),
//         INDEX idx_dates (start_date, end_date)
//       );
//     `);

//     console.log(`✅ Database '${dbName}' and table 'libraries' ready.`);
//   } catch (error) {
//     console.error("❌ Database initialization error:", error);
//     throw error;
//   } finally {
//     if (conn) await conn.end();
//   }
// };

// // =========================
// // Helper: Fetch all students and books with error handling
// // =========================
// const fetchStudentsAndBooks = async () => {
//   try {
//     const [studentsRes, booksRes] = await Promise.all([
//       axios.get(`${STUDENT_SERVICE_URL}/api/students`, { timeout: 5000 }),
//       axios.get(`${BOOK_SERVICE_URL}/api/books`, { timeout: 5000 })
//     ]);

//     const studentMap = {};
//     studentsRes.data.forEach(s => { 
//       studentMap[s.id || s._id] = s.name; 
//     });

//     const bookMap = {};
//     booksRes.data.forEach(b => { 
//       bookMap[b.id || b._id] = b.title || b.name; 
//     });

//     return { studentMap, bookMap };
//   } catch (error) {
//     console.error("❌ Error fetching students/books:", error.message);
//     // Return empty maps instead of failing completely
//     return { studentMap: {}, bookMap: {} };
//   }
// };

// // =========================
// // Utility: Safe date validation
// // =========================
// const validateDates = (startDate, endDate) => {
//   const start = new Date(startDate);
//   const end = new Date(endDate);
//   const today = new Date();
  
//   if (isNaN(start.getTime()) || isNaN(end.getTime())) {
//     return { valid: false, error: "Invalid date format" };
//   }
  
//   if (start >= end) {
//     return { valid: false, error: "End date must be after start date" };
//   }
  
//   if (start < today.setHours(0, 0, 0, 0)) {
//     return { valid: false, error: "Start date cannot be in the past" };
//   }
  
//   return { valid: true };
// };

// // =========================
// // Routes
// // =========================

// // GET all libraries with student & book names
// app.get("/api/libraries", async (req, res) => {
//   let connection;
//   try {
//     const { studentMap, bookMap } = await fetchStudentsAndBooks();
//     connection = await pool.getConnection();
    
//     const [rows] = await connection.execute(
//       'SELECT * FROM libraries ORDER BY created_at DESC'
//     );

//     const enriched = rows.map(library => ({
//       _id: library.id,
//       id: library.id,
//       studentId: library.student_id,
//       studentName: studentMap[library.student_id] || "Unknown Student",
//       bookId: library.book_id,
//       bookName: bookMap[library.book_id] || "Unknown Book",
//       startDate: library.start_date,
//       endDate: library.end_date,
//       createdAt: library.created_at
//     }));

//     res.json(enriched);
//   } catch (error) {
//     console.error("❌ Get libraries error:", error);
//     res.status(500).json({ error: "Failed to fetch libraries" });
//   } finally {
//     if (connection) connection.release();
//   }
// });

// // POST new library entry
// app.post("/api/libraries", async (req, res) => {
//   let connection;
//   try {
//     const { studentId, bookId, startDate, endDate } = req.body;
    
//     // Validation
//     if (!studentId || !bookId || !startDate || !endDate) {
//       return res.status(400).json({ error: "All fields are required" });
//     }

//     const dateValidation = validateDates(startDate, endDate);
//     if (!dateValidation.valid) {
//       return res.status(400).json({ error: dateValidation.error });
//     }

//     const { studentMap, bookMap } = await fetchStudentsAndBooks();
//     if (!studentMap[studentId]) {
//       return res.status(404).json({ error: "Student not found" });
//     }
//     if (!bookMap[bookId]) {
//       return res.status(404).json({ error: "Book not found" });
//     }

//     connection = await pool.getConnection();
//     const [result] = await connection.execute(
//       'INSERT INTO libraries (student_id, book_id, start_date, end_date) VALUES (?, ?, ?, ?)',
//       [studentId, bookId, new Date(startDate), new Date(endDate)]
//     );

//     res.status(201).json({
//       _id: result.insertId,
//       id: result.insertId,
//       studentId,
//       studentName: studentMap[studentId],
//       bookId,
//       bookName: bookMap[bookId],
//       startDate,
//       endDate,
//       message: "✅ Library record created successfully"
//     });
//   } catch (error) {
//     console.error("❌ Create library error:", error);
//     res.status(500).json({ error: "Failed to create library record" });
//   } finally {
//     if (connection) connection.release();
//   }
// });

// // PUT update library entry
// app.put("/api/libraries/:id", async (req, res) => {
//   let connection;
//   try {
//     const { studentId, bookId, startDate, endDate } = req.body;
    
//     if (!studentId || !bookId || !startDate || !endDate) {
//       return res.status(400).json({ error: "All fields are required" });
//     }

//     const dateValidation = validateDates(startDate, endDate);
//     if (!dateValidation.valid) {
//       return res.status(400).json({ error: dateValidation.error });
//     }

//     const { studentMap, bookMap } = await fetchStudentsAndBooks();
//     if (!studentMap[studentId]) {
//       return res.status(404).json({ error: "Student not found" });
//     }
//     if (!bookMap[bookId]) {
//       return res.status(404).json({ error: "Book not found" });
//     }

//     connection = await pool.getConnection();
//     const [existing] = await connection.execute(
//       'SELECT * FROM libraries WHERE id = ?', 
//       [req.params.id]
//     );
    
//     if (existing.length === 0) {
//       return res.status(404).json({ error: "Library record not found" });
//     }

//     await connection.execute(
//       'UPDATE libraries SET student_id = ?, book_id = ?, start_date = ?, end_date = ? WHERE id = ?',
//       [studentId, bookId, new Date(startDate), new Date(endDate), req.params.id]
//     );

//     res.json({
//       _id: parseInt(req.params.id),
//       id: parseInt(req.params.id),
//       studentId,
//       studentName: studentMap[studentId],
//       bookId,
//       bookName: bookMap[bookId],
//       startDate,
//       endDate,
//       message: "✅ Library record updated successfully"
//     });
//   } catch (error) {
//     console.error("❌ Update library error:", error);
//     res.status(500).json({ error: "Failed to update library record" });
//   } finally {
//     if (connection) connection.release();
//   }
// });

// // DELETE library entry
// app.delete("/api/libraries/:id", async (req, res) => {
//   let connection;
//   try {
//     connection = await pool.getConnection();
//     const [result] = await connection.execute(
//       'DELETE FROM libraries WHERE id = ?', 
//       [req.params.id]
//     );
    
//     if (result.affectedRows === 0) {
//       return res.status(404).json({ error: "Library record not found" });
//     }

//     res.json({ message: "✅ Library record deleted successfully" });
//   } catch (error) {
//     console.error("❌ Delete library error:", error);
//     res.status(500).json({ error: "Failed to delete library record" });
//   } finally {
//     if (connection) connection.release();
//   }
// });

// // GET all students (for frontend select)
// app.get("/api/library/students", async (req, res) => {
//   try {
//     const response = await axios.get(`${STUDENT_SERVICE_URL}/api/students`);
//     const students = response.data.map(s => ({ 
//       id: s.id || s._id, 
//       name: s.name 
//     }));
//     res.json(students);
//   } catch (error) {
//     console.error("❌ Failed to fetch students:", error.message);
//     res.status(500).json({ error: "Failed to fetch student names" });
//   }
// });

// // GET all books (for frontend select)
// app.get("/api/library/books", async (req, res) => {
//   try {
//     const response = await axios.get(`${BOOK_SERVICE_URL}/api/books`);
//     const books = response.data.map(b => ({ 
//       id: b.id || b._id, 
//       title: b.title || b.name 
//     }));
//     res.json(books);
//   } catch (error) {
//     console.error("❌ Failed to fetch books:", error.message);
//     res.status(500).json({ error: "Failed to fetch book names" });
//   }
// });

// // Health check endpoint
// app.get("/health", async (req, res) => {
//   try {
//     const connection = await pool.getConnection();
//     await connection.execute('SELECT 1');
//     connection.release();
    
//     res.json({ 
//       status: "✅ Library Service is healthy",
//       database: "Connected",
//       timestamp: new Date().toISOString()
//     });
//   } catch (error) {
//     res.status(503).json({ 
//       status: "❌ Service unhealthy",
//       database: "Disconnected",
//       error: error.message 
//     });
//   }
// });

// // =========================
// // Start Server
// // =========================
// const PORT = process.env.PORT || 5003;

// initDB()
//   .then(() => {
//     app.listen(PORT, () => {
//       console.log(`🏛️ Library Service running on port ${PORT}`);
//       console.log(`📚 Student Service: ${STUDENT_SERVICE_URL}`);
//       console.log(`📚 Book Service: ${BOOK_SERVICE_URL}`);
//     });
//   })
//   .catch(error => {
//     console.error("❌ Failed to start server:", error);
//     process.exit(1);
//   });








// // =========================
// // 📚 Library Service (Enhanced)
// // =========================
// import express from "express";
// import mysql from "mysql2/promise";
// import cors from "cors";
// import dotenv from "dotenv";
// import axios from "axios";

// dotenv.config();
// const app = express();

// // CORS configuration
// app.use(cors());

// app.use(express.json());

// // Service URLs with environment variables
// const STUDENT_SERVICE_URL = process.env.STUDENT_SERVICE_URL || "http://localhost:5001";
// const BOOK_SERVICE_URL = process.env.BOOK_SERVICE_URL || "http://localhost:5002";

// // =========================
// // MySQL Connection Setup with Connection Pool
// // =========================
// const createPool = () => {
//   return mysql.createPool({
//     host: process.env.DB_HOST || "localhost",
//     user: process.env.DB_USER || "root",
//     password: process.env.DB_PASSWORD || "",
//     port: process.env.DB_PORT || 3306,
//     database: process.env.DB_NAME || "library_db",
//     connectionLimit: 10,
//     acquireTimeout: 60000,
//     timeout: 60000,
//   });
// };

// const pool = createPool();

// // =========================
// // Initialize DB and Table
// // =========================
// const initDB = async () => {
//   let conn;
//   try {
//     conn = await mysql.createConnection({
//       host: process.env.DB_HOST || "localhost",
//       user: process.env.DB_USER || "root",
//       password: process.env.DB_PASSWORD || "",
//       port: process.env.DB_PORT || 3306,
//     });

//     const dbName = process.env.DB_NAME || "library_db";

//     await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\`;`);
//     await conn.query(`USE \`${dbName}\`;`);

//     await conn.query(`
//       CREATE TABLE IF NOT EXISTS libraries (
//         id INT AUTO_INCREMENT PRIMARY KEY,
//         student_id INT NOT NULL,
//         book_id INT NOT NULL,
//         start_date DATE NOT NULL,
//         end_date DATE NOT NULL,
//         created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
//         INDEX idx_student_id (student_id),
//         INDEX idx_book_id (book_id),
//         INDEX idx_dates (start_date, end_date)
//       );
//     `);

//     console.log(`✅ Database '${dbName}' and table 'libraries' ready.`);
//   } catch (error) {
//     console.error("❌ Database initialization error:", error);
//     throw error;
//   } finally {
//     if (conn) await conn.end();
//   }
// };

// // =========================
// // Helper: Fetch all students and books with error handling
// // =========================
// const fetchStudentsAndBooks = async () => {
//   try {
//     const [studentsRes, booksRes] = await Promise.all([
//       axios.get(`${STUDENT_SERVICE_URL}/api/students`, { timeout: 5000 }),
//       axios.get(`${BOOK_SERVICE_URL}/api/books`, { timeout: 5000 })
//     ]);

//     const studentMap = {};
//     studentsRes.data.forEach(s => { 
//       studentMap[s.id || s._id] = s.name; 
//     });

//     const bookMap = {};
//     booksRes.data.forEach(b => { 
//       bookMap[b.id || b._id] = b.title || b.name; 
//     });

//     return { studentMap, bookMap };
//   } catch (error) {
//     console.error("❌ Error fetching students/books:", error.message);
//     // Return empty maps instead of failing completely
//     return { studentMap: {}, bookMap: {} };
//   }
// };

// // =========================
// // Utility: Safe date validation
// // =========================
// const validateDates = (startDate, endDate) => {
//   const start = new Date(startDate);
//   const end = new Date(endDate);
//   const today = new Date();
  
//   if (isNaN(start.getTime()) || isNaN(end.getTime())) {
//     return { valid: false, error: "Invalid date format" };
//   }
  
//   if (start >= end) {
//     return { valid: false, error: "End date must be after start date" };
//   }
  
//   if (start < today.setHours(0, 0, 0, 0)) {
//     return { valid: false, error: "Start date cannot be in the past" };
//   }
  
//   return { valid: true };
// };

// // =========================
// // Routes
// // =========================

// // GET all libraries with student & book names
// app.get("/api/libraries", async (req, res) => {
//   let connection;
//   try {
//     const { studentMap, bookMap } = await fetchStudentsAndBooks();
//     connection = await pool.getConnection();
    
//     const [rows] = await connection.execute(
//       'SELECT * FROM libraries ORDER BY created_at DESC'
//     );

//     const enriched = rows.map(library => ({
//       _id: library.id,
//       id: library.id,
//       studentId: library.student_id,
//       studentName: studentMap[library.student_id] || "Unknown Student",
//       bookId: library.book_id,
//       bookName: bookMap[library.book_id] || "Unknown Book",
//       startDate: library.start_date,
//       endDate: library.end_date,
//       createdAt: library.created_at
//     }));

//     res.json(enriched);
//   } catch (error) {
//     console.error("❌ Get libraries error:", error);
//     res.status(500).json({ error: "Failed to fetch libraries" });
//   } finally {
//     if (connection) connection.release();
//   }
// });

// // POST new library entry
// app.post("/api/libraries", async (req, res) => {
//   let connection;
//   try {
//     const { studentId, bookId, startDate, endDate } = req.body;
    
//     // Validation
//     if (!studentId || !bookId || !startDate || !endDate) {
//       return res.status(400).json({ error: "All fields are required" });
//     }

//     const dateValidation = validateDates(startDate, endDate);
//     if (!dateValidation.valid) {
//       return res.status(400).json({ error: dateValidation.error });
//     }

//     const { studentMap, bookMap } = await fetchStudentsAndBooks();
//     if (!studentMap[studentId]) {
//       return res.status(404).json({ error: "Student not found" });
//     }
//     if (!bookMap[bookId]) {
//       return res.status(404).json({ error: "Book not found" });
//     }

//     connection = await pool.getConnection();
//     const [result] = await connection.execute(
//       'INSERT INTO libraries (student_id, book_id, start_date, end_date) VALUES (?, ?, ?, ?)',
//       [studentId, bookId, new Date(startDate), new Date(endDate)]
//     );

//     res.status(201).json({
//       _id: result.insertId,
//       id: result.insertId,
//       studentId,
//       studentName: studentMap[studentId],
//       bookId,
//       bookName: bookMap[bookId],
//       startDate,
//       endDate,
//       message: "✅ Library record created successfully"
//     });
//   } catch (error) {
//     console.error("❌ Create library error:", error);
//     res.status(500).json({ error: "Failed to create library record" });
//   } finally {
//     if (connection) connection.release();
//   }
// });

// // PUT update library entry
// app.put("/api/libraries/:id", async (req, res) => {
//   let connection;
//   try {
//     const { studentId, bookId, startDate, endDate } = req.body;
    
//     if (!studentId || !bookId || !startDate || !endDate) {
//       return res.status(400).json({ error: "All fields are required" });
//     }

//     const dateValidation = validateDates(startDate, endDate);
//     if (!dateValidation.valid) {
//       return res.status(400).json({ error: dateValidation.error });
//     }

//     const { studentMap, bookMap } = await fetchStudentsAndBooks();
//     if (!studentMap[studentId]) {
//       return res.status(404).json({ error: "Student not found" });
//     }
//     if (!bookMap[bookId]) {
//       return res.status(404).json({ error: "Book not found" });
//     }

//     connection = await pool.getConnection();
//     const [existing] = await connection.execute(
//       'SELECT * FROM libraries WHERE id = ?', 
//       [req.params.id]
//     );
    
//     if (existing.length === 0) {
//       return res.status(404).json({ error: "Library record not found" });
//     }

//     await connection.execute(
//       'UPDATE libraries SET student_id = ?, book_id = ?, start_date = ?, end_date = ? WHERE id = ?',
//       [studentId, bookId, new Date(startDate), new Date(endDate), req.params.id]
//     );

//     res.json({
//       _id: parseInt(req.params.id),
//       id: parseInt(req.params.id),
//       studentId,
//       studentName: studentMap[studentId],
//       bookId,
//       bookName: bookMap[bookId],
//       startDate,
//       endDate,
//       message: "✅ Library record updated successfully"
//     });
//   } catch (error) {
//     console.error("❌ Update library error:", error);
//     res.status(500).json({ error: "Failed to update library record" });
//   } finally {
//     if (connection) connection.release();
//   }
// });

// // DELETE library entry
// app.delete("/api/libraries/:id", async (req, res) => {
//   let connection;
//   try {
//     connection = await pool.getConnection();
//     const [result] = await connection.execute(
//       'DELETE FROM libraries WHERE id = ?', 
//       [req.params.id]
//     );
    
//     if (result.affectedRows === 0) {
//       return res.status(404).json({ error: "Library record not found" });
//     }

//     res.json({ message: "✅ Library record deleted successfully" });
//   } catch (error) {
//     console.error("❌ Delete library error:", error);
//     res.status(500).json({ error: "Failed to delete library record" });
//   } finally {
//     if (connection) connection.release();
//   }
// });

// // GET all students (for frontend select)
// app.get("/api/library/students", async (req, res) => {
//   try {
//     const response = await axios.get(`${STUDENT_SERVICE_URL}/api/students`);
//     const students = response.data.map(s => ({ 
//       id: s.id || s._id, 
//       name: s.name 
//     }));
//     res.json(students);
//   } catch (error) {
//     console.error("❌ Failed to fetch students:", error.message);
//     res.status(500).json({ error: "Failed to fetch student names" });
//   }
// });

// // GET all books (for frontend select)
// app.get("/api/library/books", async (req, res) => {
//   try {
//     const response = await axios.get(`${BOOK_SERVICE_URL}/api/books`);
//     const books = response.data.map(b => ({ 
//       id: b.id || b._id, 
//       title: b.title || b.name 
//     }));
//     res.json(books);
//   } catch (error) {
//     console.error("❌ Failed to fetch books:", error.message);
//     res.status(500).json({ error: "Failed to fetch book names" });
//   }
// });

// // Health check endpoint
// app.get("/health", async (req, res) => {
//   try {
//     const connection = await pool.getConnection();
//     await connection.execute('SELECT 1');
//     connection.release();
    
//     res.json({ 
//       status: "✅ Library Service is healthy",
//       database: "Connected",
//       timestamp: new Date().toISOString()
//     });
//   } catch (error) {
//     res.status(503).json({ 
//       status: "❌ Service unhealthy",
//       database: "Disconnected",
//       error: error.message 
//     });
//   }
// });

// // =========================
// // Start Server
// // =========================
// const PORT = process.env.PORT || 5003;

// initDB()
//   .then(() => {
//     app.listen(PORT, () => {
//       console.log(`🏛️ Library Service running on port ${PORT}`);
//       console.log(`📚 Student Service: ${STUDENT_SERVICE_URL}`);
//       console.log(`📚 Book Service: ${BOOK_SERVICE_URL}`);
//     });
//   })
//   .catch(error => {
//     console.error("❌ Failed to start server:", error);
//     process.exit(1);
//   });








// // // =========================
// // // 📚 Library Service (Enhanced)
// // // =========================
// // import express from "express";
// // import mysql from "mysql2/promise";
// // import cors from "cors";
// // import dotenv from "dotenv";
// // import axios from "axios";

// // dotenv.config();
// // const app = express();

// // // CORS configuration
// // app.use(cors());

// // app.use(express.json());

// // // Service URLs with environment variables
// // const STUDENT_SERVICE_URL = process.env.STUDENT_SERVICE_URL || "http://localhost:5001";
// // const BOOK_SERVICE_URL = process.env.BOOK_SERVICE_URL || "http://localhost:5002";

// // // =========================
// // // MySQL Connection Setup with Connection Pool
// // // =========================
// // const createPool = () => {
// //   return mysql.createPool({
// //     host: process.env.DB_HOST || "localhost",
// //     user: process.env.DB_USER || "root",
// //     password: process.env.DB_PASSWORD || "",
// //     port: process.env.DB_PORT || 3306,
// //     database: process.env.DB_NAME || "library_db",
// //     connectionLimit: 10,
// //     acquireTimeout: 60000,
// //     timeout: 60000,
// //   });
// // };

// // const pool = createPool();

// // // =========================
// // // Initialize DB and Table
// // // =========================
// // const initDB = async () => {
// //   let conn;
// //   try {
// //     conn = await mysql.createConnection({
// //       host: process.env.DB_HOST || "localhost",
// //       user: process.env.DB_USER || "root",
// //       password: process.env.DB_PASSWORD || "",
// //       port: process.env.DB_PORT || 3306,
// //     });

// //     const dbName = process.env.DB_NAME || "library_db";

// //     await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\`;`);
// //     await conn.query(`USE \`${dbName}\`;`);

// //     await conn.query(`
// //       CREATE TABLE IF NOT EXISTS libraries (
// //         id INT AUTO_INCREMENT PRIMARY KEY,
// //         student_id INT NOT NULL,
// //         book_id INT NOT NULL,
// //         start_date DATE NOT NULL,
// //         end_date DATE NOT NULL,
// //         created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
// //         INDEX idx_student_id (student_id),
// //         INDEX idx_book_id (book_id),
// //         INDEX idx_dates (start_date, end_date)
// //       );
// //     `);

// //     console.log(`✅ Database '${dbName}' and table 'libraries' ready.`);
// //   } catch (error) {
// //     console.error("❌ Database initialization error:", error);
// //     throw error;
// //   } finally {
// //     if (conn) await conn.end();
// //   }
// // };

// // // =========================
// // // Helper: Fetch all students and books with error handling
// // // =========================
// // const fetchStudentsAndBooks = async () => {
// //   try {
// //     const [studentsRes, booksRes] = await Promise.all([
// //       axios.get(`${STUDENT_SERVICE_URL}/api/students`, { timeout: 5000 }),
// //       axios.get(`${BOOK_SERVICE_URL}/api/books`, { timeout: 5000 })
// //     ]);

// //     const studentMap = {};
// //     studentsRes.data.forEach(s => { 
// //       studentMap[s.id || s._id] = s.name; 
// //     });

// //     const bookMap = {};
// //     booksRes.data.forEach(b => { 
// //       bookMap[b.id || b._id] = b.title || b.name; 
// //     });

// //     return { studentMap, bookMap };
// //   } catch (error) {
// //     console.error("❌ Error fetching students/books:", error.message);
// //     // Return empty maps instead of failing completely
// //     return { studentMap: {}, bookMap: {} };
// //   }
// // };

// // // =========================
// // // Utility: Safe date validation
// // // =========================
// // const validateDates = (startDate, endDate) => {
// //   const start = new Date(startDate);
// //   const end = new Date(endDate);
// //   const today = new Date();
  
// //   if (isNaN(start.getTime()) || isNaN(end.getTime())) {
// //     return { valid: false, error: "Invalid date format" };
// //   }
  
// //   if (start >= end) {
// //     return { valid: false, error: "End date must be after start date" };
// //   }
  
// //   if (start < today.setHours(0, 0, 0, 0)) {
// //     return { valid: false, error: "Start date cannot be in the past" };
// //   }
  
// //   return { valid: true };
// // };

// // // =========================
// // // Routes
// // // =========================

// // // GET all libraries with student & book names
// // app.get("/api/libraries", async (req, res) => {
// //   let connection;
// //   try {
// //     const { studentMap, bookMap } = await fetchStudentsAndBooks();
// //     connection = await pool.getConnection();
    
// //     const [rows] = await connection.execute(
// //       'SELECT * FROM libraries ORDER BY created_at DESC'
// //     );

// //     const enriched = rows.map(library => ({
// //       _id: library.id,
// //       id: library.id,
// //       studentId: library.student_id,
// //       studentName: studentMap[library.student_id] || "Unknown Student",
// //       bookId: library.book_id,
// //       bookName: bookMap[library.book_id] || "Unknown Book",
// //       startDate: library.start_date,
// //       endDate: library.end_date,
// //       createdAt: library.created_at
// //     }));

// //     res.json(enriched);
// //   } catch (error) {
// //     console.error("❌ Get libraries error:", error);
// //     res.status(500).json({ error: "Failed to fetch libraries" });
// //   } finally {
// //     if (connection) connection.release();
// //   }
// // });

// // // POST new library entry
// // app.post("/api/libraries", async (req, res) => {
// //   let connection;
// //   try {
// //     const { studentId, bookId, startDate, endDate } = req.body;
    
// //     // Validation
// //     if (!studentId || !bookId || !startDate || !endDate) {
// //       return res.status(400).json({ error: "All fields are required" });
// //     }

// //     const dateValidation = validateDates(startDate, endDate);
// //     if (!dateValidation.valid) {
// //       return res.status(400).json({ error: dateValidation.error });
// //     }

// //     const { studentMap, bookMap } = await fetchStudentsAndBooks();
// //     if (!studentMap[studentId]) {
// //       return res.status(404).json({ error: "Student not found" });
// //     }
// //     if (!bookMap[bookId]) {
// //       return res.status(404).json({ error: "Book not found" });
// //     }

// //     connection = await pool.getConnection();
// //     const [result] = await connection.execute(
// //       'INSERT INTO libraries (student_id, book_id, start_date, end_date) VALUES (?, ?, ?, ?)',
// //       [studentId, bookId, new Date(startDate), new Date(endDate)]
// //     );

// //     res.status(201).json({
// //       _id: result.insertId,
// //       id: result.insertId,
// //       studentId,
// //       studentName: studentMap[studentId],
// //       bookId,
// //       bookName: bookMap[bookId],
// //       startDate,
// //       endDate,
// //       message: "✅ Library record created successfully"
// //     });
// //   } catch (error) {
// //     console.error("❌ Create library error:", error);
// //     res.status(500).json({ error: "Failed to create library record" });
// //   } finally {
// //     if (connection) connection.release();
// //   }
// // });

// // // PUT update library entry
// // app.put("/api/libraries/:id", async (req, res) => {
// //   let connection;
// //   try {
// //     const { studentId, bookId, startDate, endDate } = req.body;
    
// //     if (!studentId || !bookId || !startDate || !endDate) {
// //       return res.status(400).json({ error: "All fields are required" });
// //     }

// //     const dateValidation = validateDates(startDate, endDate);
// //     if (!dateValidation.valid) {
// //       return res.status(400).json({ error: dateValidation.error });
// //     }

// //     const { studentMap, bookMap } = await fetchStudentsAndBooks();
// //     if (!studentMap[studentId]) {
// //       return res.status(404).json({ error: "Student not found" });
// //     }
// //     if (!bookMap[bookId]) {
// //       return res.status(404).json({ error: "Book not found" });
// //     }

// //     connection = await pool.getConnection();
// //     const [existing] = await connection.execute(
// //       'SELECT * FROM libraries WHERE id = ?', 
// //       [req.params.id]
// //     );
    
// //     if (existing.length === 0) {
// //       return res.status(404).json({ error: "Library record not found" });
// //     }

// //     await connection.execute(
// //       'UPDATE libraries SET student_id = ?, book_id = ?, start_date = ?, end_date = ? WHERE id = ?',
// //       [studentId, bookId, new Date(startDate), new Date(endDate), req.params.id]
// //     );

// //     res.json({
// //       _id: parseInt(req.params.id),
// //       id: parseInt(req.params.id),
// //       studentId,
// //       studentName: studentMap[studentId],
// //       bookId,
// //       bookName: bookMap[bookId],
// //       startDate,
// //       endDate,
// //       message: "✅ Library record updated successfully"
// //     });
// //   } catch (error) {
// //     console.error("❌ Update library error:", error);
// //     res.status(500).json({ error: "Failed to update library record" });
// //   } finally {
// //     if (connection) connection.release();
// //   }
// // });

// // // DELETE library entry
// // app.delete("/api/libraries/:id", async (req, res) => {
// //   let connection;
// //   try {
// //     connection = await pool.getConnection();
// //     const [result] = await connection.execute(
// //       'DELETE FROM libraries WHERE id = ?', 
// //       [req.params.id]
// //     );
    
// //     if (result.affectedRows === 0) {
// //       return res.status(404).json({ error: "Library record not found" });
// //     }

// //     res.json({ message: "✅ Library record deleted successfully" });
// //   } catch (error) {
// //     console.error("❌ Delete library error:", error);
// //     res.status(500).json({ error: "Failed to delete library record" });
// //   } finally {
// //     if (connection) connection.release();
// //   }
// // });

// // // GET all students (for frontend select)
// // app.get("/api/library/students", async (req, res) => {
// //   try {
// //     const response = await axios.get(`${STUDENT_SERVICE_URL}/api/students`);
// //     const students = response.data.map(s => ({ 
// //       id: s.id || s._id, 
// //       name: s.name 
// //     }));
// //     res.json(students);
// //   } catch (error) {
// //     console.error("❌ Failed to fetch students:", error.message);
// //     res.status(500).json({ error: "Failed to fetch student names" });
// //   }
// // });

// // // GET all books (for frontend select)
// // app.get("/api/library/books", async (req, res) => {
// //   try {
// //     const response = await axios.get(`${BOOK_SERVICE_URL}/api/books`);
// //     const books = response.data.map(b => ({ 
// //       id: b.id || b._id, 
// //       title: b.title || b.name 
// //     }));
// //     res.json(books);
// //   } catch (error) {
// //     console.error("❌ Failed to fetch books:", error.message);
// //     res.status(500).json({ error: "Failed to fetch book names" });
// //   }
// // });

// // // Health check endpoint
// // app.get("/health", async (req, res) => {
// //   try {
// //     const connection = await pool.getConnection();
// //     await connection.execute('SELECT 1');
// //     connection.release();
    
// //     res.json({ 
// //       status: "✅ Library Service is healthy",
// //       database: "Connected",
// //       timestamp: new Date().toISOString()
// //     });
// //   } catch (error) {
// //     res.status(503).json({ 
// //       status: "❌ Service unhealthy",
// //       database: "Disconnected",
// //       error: error.message 
// //     });
// //   }
// // });

// // // =========================
// // // Start Server
// // // =========================
// // const PORT = process.env.PORT || 5003;

// // initDB()
// //   .then(() => {
// //     app.listen(PORT, () => {
// //       console.log(`🏛️ Library Service running on port ${PORT}`);
// //       console.log(`📚 Student Service: ${STUDENT_SERVICE_URL}`);
// //       console.log(`📚 Book Service: ${BOOK_SERVICE_URL}`);
// //     });
// //   })
// //   .catch(error => {
// //     console.error("❌ Failed to start server:", error);
// //     process.exit(1);
// //   });