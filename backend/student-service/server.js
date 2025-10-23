










import express from "express";
import { MongoClient, ObjectId } from "mongodb";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import fs from "fs";
import multer from "multer";
import { fileURLToPath } from "url";

dotenv.config();
const app = express();
app.use(cors());
app.use(express.json());

// =========================
// MongoDB Connection Setup
// =========================
const createConnection = async () => {
  const uri = process.env.MONGO_URI || "mongodb://localhost:27017";
  const client = new MongoClient(uri);
  await client.connect();
  return client;
};

const getDB = async (client) => {
  const dbName = process.env.DB_NAME || "student_db";
  return client.db(dbName);
};

// =========================
// Initialize DB & Collection
// =========================
const initDB = async () => {
  let client;
  try {
    client = await createConnection();
    const db = await getDB(client);
    
    // Check if collection exists, create if not
    const collections = await db.listCollections().toArray();
    const collectionExists = collections.some(col => col.name === 'students');
    
    if (!collectionExists) {
      await db.createCollection('students');
      // Create index for better query performance
      await db.collection('students').createIndex({ created_at: -1 });
      console.log(`✅ Database '${db.databaseName}' and collection 'students' ready.`);
    } else {
      console.log(`✅ Database '${db.databaseName}' and collection 'students' already exist.`);
    }
  } catch (error) {
    console.error("❌ Database initialization error:", error);
    throw error;
  } finally {
    if (client) await client.close();
  }
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ======================
// Upload Directory Setup
// ======================
const UPLOAD_DIR = path.join(__dirname, "uploads");
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

app.use("/uploads", express.static(UPLOAD_DIR));

// ======================
// Multer Setup
// ======================
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

// ======================
// POST /api/students/upload
// ======================
app.post(
  "/api/students/upload",
  upload.fields([
    { name: "photo", maxCount: 1 },
    { name: "video", maxCount: 1 },
  ]),
  async (req, res) => {
    let client;
    try {
      const { name, class: studentClass } = req.body;

      if (!name || !studentClass) {
        return res.status(400).json({ error: "Name & Class required" });
      }

      const photoURL = req.files?.photo?.[0] ? "/uploads/" + req.files.photo[0].filename : null;
      const videoURL = req.files?.video?.[0] ? "/uploads/" + req.files.video[0].filename : null;

      client = await createConnection();
      const db = await getDB(client);
      const students = db.collection('students');

      const studentData = {
        name,
        class: studentClass,
        photo_url: photoURL,
        video_url: videoURL,
        created_at: new Date()
      };

      const result = await students.insertOne(studentData);

      const transformedStudent = {
        _id: result.insertedId,
        name: studentData.name,
        class: studentData.class,
        photoURL: studentData.photo_url,
        videoURL: studentData.video_url,
        createdAt: studentData.created_at,
      };

      return res.status(201).json({ message: "✅ Student created", student: transformedStudent });
    } catch (err) {
      console.error("Upload error:", err);
      return res.status(500).json({ error: "Failed to create student: " + err.message });
    } finally {
      if (client) await client.close();
    }
  }
);

// =========================
// Student APIs
// =========================

// GET all students
app.get("/api/students", async (req, res) => {
  let client;
  try {
    client = await createConnection();
    const db = await getDB(client);
    const students = db.collection('students');

    const rows = await students.find().sort({ created_at: -1 }).toArray();

    const transformedRows = rows.map(student => ({
      _id: student._id,
      name: student.name,
      class: student.class,
      photoURL: student.photo_url,
      videoURL: student.video_url,
      createdAt: student.created_at
    }));

    res.json(transformedRows);
  } catch (error) {
    console.error("❌ Get students error:", error);
    res.status(500).json({ error: "Failed to fetch students" });
  } finally {
    if (client) await client.close();
  }
});

// GET single student by ID
app.get("/api/students/:id", async (req, res) => {
  let client;
  try {
    client = await createConnection();
    const db = await getDB(client);
    const students = db.collection('students');

    const student = await students.findOne({ _id: new ObjectId(req.params.id) });

    if (!student) return res.status(404).json({ error: "Student not found" });

    res.json({
      _id: student._id,
      name: student.name,
      class: student.class,
      photoURL: student.photo_url,
      videoURL: student.video_url,
      createdAt: student.created_at
    });
  } catch (error) {
    console.error("❌ Get student error:", error);
    res.status(500).json({ error: "Failed to fetch student" });
  } finally {
    if (client) await client.close();
  }
});

// POST new student
app.post("/api/students", async (req, res) => {
  const { name, class: className, photoURL, videoURL } = req.body;

  if (!name) {
    return res.status(400).json({ error: "Student name is required" });
  }

  let client;
  try {
    client = await createConnection();
    const db = await getDB(client);
    const students = db.collection('students');

    const studentData = {
      name,
      class: className || null,
      photo_url: photoURL || null,
      video_url: videoURL || null,
      created_at: new Date()
    };

    const result = await students.insertOne(studentData);

    res.status(201).json({
      message: "✅ Student created successfully",
      student: {
        _id: result.insertedId,
        name,
        class: className,
        photoURL,
        videoURL,
        createdAt: studentData.created_at
      }
    });
  } catch (error) {
    console.error("❌ Create student error:", error);
    res.status(500).json({ error: "Failed to create student" });
  } finally {
    if (client) await client.close();
  }
});

// ======================
// Enhanced PUT with File Cleanup
// ======================
app.put(
  "/api/students/:id",
  upload.fields([
    { name: "photo", maxCount: 1 },
    { name: "video", maxCount: 1 },
  ]),
  async (req, res) => {
    const { id } = req.params;
    const { name, class: className } = req.body;

    if (!name || !className) {
      return res.status(400).json({ error: "Name and class are required" });
    }

    let client;
    try {
      client = await createConnection();
      const db = await getDB(client);
      const students = db.collection('students');

      // Check if student exists
      const currentStudent = await students.findOne({ _id: new ObjectId(id) });
      if (!currentStudent) {
        // Clean up uploaded files if student doesn't exist
        if (req.files?.photo?.[0]) {
          fs.unlinkSync(req.files.photo[0].path);
        }
        if (req.files?.video?.[0]) {
          fs.unlinkSync(req.files.video[0].path);
        }
        return res.status(404).json({ error: "Student not found" });
      }

      // Arrays to track old files that need cleanup
      const filesToDelete = [];
      
      // Handle file URLs
      let photoURL = currentStudent.photo_url;
      let videoURL = currentStudent.video_url;

      // Handle photo update
      if (req.files?.photo?.[0]) {
        // Mark old photo for deletion if it exists
        if (currentStudent.photo_url) {
          const oldPhotoPath = path.join(__dirname, currentStudent.photo_url);
          if (fs.existsSync(oldPhotoPath)) {
            filesToDelete.push(oldPhotoPath);
          }
        }
        photoURL = "/uploads/" + req.files.photo[0].filename;
      }
      
      // Handle video update
      if (req.files?.video?.[0]) {
        // Mark old video for deletion if it exists
        if (currentStudent.video_url) {
          const oldVideoPath = path.join(__dirname, currentStudent.video_url);
          if (fs.existsSync(oldVideoPath)) {
            filesToDelete.push(oldVideoPath);
          }
        }
        videoURL = "/uploads/" + req.files.video[0].filename;
      }

      // Update student in database
      const result = await students.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            name,
            class: className,
            photo_url: photoURL,
            video_url: videoURL,
            created_at: currentStudent.created_at
          }
        }
      );

      if (result.modifiedCount === 0) {
        // Clean up newly uploaded files if update failed
        if (req.files?.photo?.[0]) {
          fs.unlinkSync(req.files.photo[0].path);
        }
        if (req.files?.video?.[0]) {
          fs.unlinkSync(req.files.video[0].path);
        }
        return res.status(400).json({ error: "No changes made" });
      }

      // Delete old files after successful update
      filesToDelete.forEach(filePath => {
        try {
          fs.unlinkSync(filePath);
        } catch (err) {
          console.warn(`⚠️ Could not delete old file: ${filePath}`, err);
        }
      });

      // Return updated student
      const updatedStudent = await students.findOne({ _id: new ObjectId(id) });

      res.json({
        message: "✅ Student updated successfully",
        student: {
          _id: updatedStudent._id,
          name: updatedStudent.name,
          class: updatedStudent.class,
          photoURL: updatedStudent.photo_url,
          videoURL: updatedStudent.video_url,
          createdAt: updatedStudent.created_at
        }
      });

    } catch (err) {
      console.error("❌ Update error:", err);
      
      // Clean up uploaded files on error
      if (req.files?.photo?.[0]) {
        fs.unlinkSync(req.files.photo[0].path);
      }
      if (req.files?.video?.[0]) {
        fs.unlinkSync(req.files.video[0].path);
      }
      
      res.status(500).json({ error: "Failed to update student: " + err.message });
    } finally {
      if (client) await client.close();
    }
  }
);

// DELETE student
app.delete("/api/students/:id", async (req, res) => {
  const { id } = req.params;
  let client;
  
  try {
    client = await createConnection();
    const db = await getDB(client);
    const students = db.collection('students');

    // Check if student exists
    const currentStudent = await students.findOne({ _id: new ObjectId(id) });
    if (!currentStudent) {
      return res.status(404).json({ error: "Student not found" });
    }

    // Delete student
    const result = await students.deleteOne({ _id: new ObjectId(id) });
    
    if (result.deletedCount === 0) {
      return res.status(400).json({ error: "Failed to delete student" });
    }

    res.json({ message: "✅ Student deleted successfully" });
  } catch (error) {
    console.error("❌ Delete student error:", error);
    res.status(500).json({ error: "Failed to delete student" });
  } finally {
    if (client) await client.close();
  }
});

// =========================
// Start Server
// =========================
const PORT = process.env.PORT || 5001;

initDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`🧑‍🎓 Student Service running on port ${PORT}`);
    });
  })
  .catch(error => {
    console.error("❌ Failed to initialize database:", error);
    process.exit(1);
  });













// import express from "express";
// import { MongoClient, ObjectId } from "mongodb";
// import cors from "cors";
// import dotenv from "dotenv";
// import path from "path";
// import fs from "fs";
// import multer from "multer";
// import { fileURLToPath } from "url";

// dotenv.config();
// const app = express();
// app.use(cors());
// app.use(express.json());

// // =========================
// // MongoDB Connection Setup
// // =========================
// const createConnection = async () => {
//   const uri = process.env.MONGO_URI || "mongodb://localhost:27017";
//   const client = new MongoClient(uri);
//   await client.connect();
//   return client;
// };

// const getDB = async (client) => {
//   const dbName = process.env.DB_NAME || "student_db";
//   return client.db(dbName);
// };

// // =========================
// // Initialize DB & Collection
// // =========================
// const initDB = async () => {
//   let client;
//   try {
//     client = await createConnection();
//     const db = await getDB(client);
    
//     // Check if collection exists, create if not
//     const collections = await db.listCollections().toArray();
//     const collectionExists = collections.some(col => col.name === 'students');
    
//     if (!collectionExists) {
//       await db.createCollection('students');
//       // Create index for better query performance
//       await db.collection('students').createIndex({ created_at: -1 });
//       console.log(`✅ Database '${db.databaseName}' and collection 'students' ready.`);
//     } else {
//       console.log(`✅ Database '${db.databaseName}' and collection 'students' already exist.`);
//     }
//   } catch (error) {
//     console.error("❌ Database initialization error:", error);
//     throw error;
//   } finally {
//     if (client) await client.close();
//   }
// };

// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);

// // ======================
// // Upload Directory Setup
// // ======================
// const UPLOAD_DIR = path.join(__dirname, "uploads");
// if (!fs.existsSync(UPLOAD_DIR)) {
//   fs.mkdirSync(UPLOAD_DIR, { recursive: true });
// }

// app.use("/uploads", express.static(UPLOAD_DIR));

// // ======================
// // Multer Setup
// // ======================
// const storage = multer.diskStorage({
//   destination: (req, file, cb) => {
//     cb(null, UPLOAD_DIR);
//   },
//   filename: (req, file, cb) => {
//     const unique = Date.now() + "-" + Math.round(Math.random() * 1e9);
//     cb(null, unique + path.extname(file.originalname));
//   },
// });

// const upload = multer({
//   storage,
//   limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
// });

// // ======================
// // POST /api/students/upload
// // ======================
// app.post(
//   "/api/students/upload",
//   upload.fields([
//     { name: "photo", maxCount: 1 },
//     { name: "video", maxCount: 1 },
//   ]),
//   async (req, res) => {
//     let client;
//     try {
//       const { name, class: studentClass } = req.body;

//       if (!name || !studentClass) {
//         return res.status(400).json({ error: "Name & Class required" });
//       }

//       const photoURL = req.files?.photo?.[0] ? "/uploads/" + req.files.photo[0].filename : null;
//       const videoURL = req.files?.video?.[0] ? "/uploads/" + req.files.video[0].filename : null;

//       client = await createConnection();
//       const db = await getDB(client);
//       const students = db.collection('students');

//       const studentData = {
//         name,
//         class: studentClass,
//         photo_url: photoURL,
//         video_url: videoURL,
//         created_at: new Date()
//       };

//       const result = await students.insertOne(studentData);

//       const transformedStudent = {
//         _id: result.insertedId,
//         name: studentData.name,
//         class: studentData.class,
//         photoURL: studentData.photo_url,
//         videoURL: studentData.video_url,
//         createdAt: studentData.created_at,
//       };

//       return res.status(201).json({ message: "✅ Student created", student: transformedStudent });
//     } catch (err) {
//       console.error("Upload error:", err);
//       return res.status(500).json({ error: "Failed to create student: " + err.message });
//     } finally {
//       if (client) await client.close();
//     }
//   }
// );

// // =========================
// // Student APIs
// // =========================

// // GET all students
// app.get("/api/students", async (req, res) => {
//   let client;
//   try {
//     client = await createConnection();
//     const db = await getDB(client);
//     const students = db.collection('students');

//     const rows = await students.find().sort({ created_at: -1 }).toArray();

//     const transformedRows = rows.map(student => ({
//       _id: student._id,
//       name: student.name,
//       class: student.class,
//       photoURL: student.photo_url,
//       videoURL: student.video_url,
//       createdAt: student.created_at
//     }));

//     res.json(transformedRows);
//   } catch (error) {
//     console.error("❌ Get students error:", error);
//     res.status(500).json({ error: "Failed to fetch students" });
//   } finally {
//     if (client) await client.close();
//   }
// });

// // GET single student by ID
// app.get("/api/students/:id", async (req, res) => {
//   let client;
//   try {
//     client = await createConnection();
//     const db = await getDB(client);
//     const students = db.collection('students');

//     const student = await students.findOne({ _id: new ObjectId(req.params.id) });

//     if (!student) return res.status(404).json({ error: "Student not found" });

//     res.json({
//       _id: student._id,
//       name: student.name,
//       class: student.class,
//       photoURL: student.photo_url,
//       videoURL: student.video_url,
//       createdAt: student.created_at
//     });
//   } catch (error) {
//     console.error("❌ Get student error:", error);
//     res.status(500).json({ error: "Failed to fetch student" });
//   } finally {
//     if (client) await client.close();
//   }
// });

// // POST new student
// app.post("/api/students", async (req, res) => {
//   const { name, class: className, photoURL, videoURL } = req.body;

//   if (!name) {
//     return res.status(400).json({ error: "Student name is required" });
//   }

//   let client;
//   try {
//     client = await createConnection();
//     const db = await getDB(client);
//     const students = db.collection('students');

//     const studentData = {
//       name,
//       class: className || null,
//       photo_url: photoURL || null,
//       video_url: videoURL || null,
//       created_at: new Date()
//     };

//     const result = await students.insertOne(studentData);

//     res.status(201).json({
//       message: "✅ Student created successfully",
//       student: {
//         _id: result.insertedId,
//         name,
//         class: className,
//         photoURL,
//         videoURL,
//         createdAt: studentData.created_at
//       }
//     });
//   } catch (error) {
//     console.error("❌ Create student error:", error);
//     res.status(500).json({ error: "Failed to create student" });
//   } finally {
//     if (client) await client.close();
//   }
// });

// // ======================
// // Enhanced PUT with File Cleanup
// // ======================
// app.put(
//   "/api/students/:id",
//   upload.fields([
//     { name: "photo", maxCount: 1 },
//     { name: "video", maxCount: 1 },
//   ]),
//   async (req, res) => {
//     const { id } = req.params;
//     const { name, class: className } = req.body;

//     if (!name || !className) {
//       return res.status(400).json({ error: "Name and class are required" });
//     }

//     let client;
//     try {
//       client = await createConnection();
//       const db = await getDB(client);
//       const students = db.collection('students');

//       // Check if student exists
//       const currentStudent = await students.findOne({ _id: new ObjectId(id) });
//       if (!currentStudent) {
//         // Clean up uploaded files if student doesn't exist
//         if (req.files?.photo?.[0]) {
//           fs.unlinkSync(req.files.photo[0].path);
//         }
//         if (req.files?.video?.[0]) {
//           fs.unlinkSync(req.files.video[0].path);
//         }
//         return res.status(404).json({ error: "Student not found" });
//       }

//       // Arrays to track old files that need cleanup
//       const filesToDelete = [];
      
//       // Handle file URLs
//       let photoURL = currentStudent.photo_url;
//       let videoURL = currentStudent.video_url;

//       // Handle photo update
//       if (req.files?.photo?.[0]) {
//         // Mark old photo for deletion if it exists
//         if (currentStudent.photo_url) {
//           const oldPhotoPath = path.join(__dirname, currentStudent.photo_url);
//           if (fs.existsSync(oldPhotoPath)) {
//             filesToDelete.push(oldPhotoPath);
//           }
//         }
//         photoURL = "/uploads/" + req.files.photo[0].filename;
//       }
      
//       // Handle video update
//       if (req.files?.video?.[0]) {
//         // Mark old video for deletion if it exists
//         if (currentStudent.video_url) {
//           const oldVideoPath = path.join(__dirname, currentStudent.video_url);
//           if (fs.existsSync(oldVideoPath)) {
//             filesToDelete.push(oldVideoPath);
//           }
//         }
//         videoURL = "/uploads/" + req.files.video[0].filename;
//       }

//       // Update student in database
//       const result = await students.updateOne(
//         { _id: new ObjectId(id) },
//         {
//           $set: {
//             name,
//             class: className,
//             photo_url: photoURL,
//             video_url: videoURL,
//             created_at: currentStudent.created_at
//           }
//         }
//       );

//       if (result.modifiedCount === 0) {
//         // Clean up newly uploaded files if update failed
//         if (req.files?.photo?.[0]) {
//           fs.unlinkSync(req.files.photo[0].path);
//         }
//         if (req.files?.video?.[0]) {
//           fs.unlinkSync(req.files.video[0].path);
//         }
//         return res.status(400).json({ error: "No changes made" });
//       }

//       // Delete old files after successful update
//       filesToDelete.forEach(filePath => {
//         try {
//           fs.unlinkSync(filePath);
//         } catch (err) {
//           console.warn(`⚠️ Could not delete old file: ${filePath}`, err);
//         }
//       });

//       // Return updated student
//       const updatedStudent = await students.findOne({ _id: new ObjectId(id) });

//       res.json({
//         message: "✅ Student updated successfully",
//         student: {
//           _id: updatedStudent._id,
//           name: updatedStudent.name,
//           class: updatedStudent.class,
//           photoURL: updatedStudent.photo_url,
//           videoURL: updatedStudent.video_url,
//           createdAt: updatedStudent.created_at
//         }
//       });

//     } catch (err) {
//       console.error("❌ Update error:", err);
      
//       // Clean up uploaded files on error
//       if (req.files?.photo?.[0]) {
//         fs.unlinkSync(req.files.photo[0].path);
//       }
//       if (req.files?.video?.[0]) {
//         fs.unlinkSync(req.files.video[0].path);
//       }
      
//       res.status(500).json({ error: "Failed to update student: " + err.message });
//     } finally {
//       if (client) await client.close();
//     }
//   }
// );

// // DELETE student
// app.delete("/api/students/:id", async (req, res) => {
//   const { id } = req.params;
//   let client;
  
//   try {
//     client = await createConnection();
//     const db = await getDB(client);
//     const students = db.collection('students');

//     // Check if student exists
//     const currentStudent = await students.findOne({ _id: new ObjectId(id) });
//     if (!currentStudent) {
//       return res.status(404).json({ error: "Student not found" });
//     }

//     // Delete student
//     const result = await students.deleteOne({ _id: new ObjectId(id) });
    
//     if (result.deletedCount === 0) {
//       return res.status(400).json({ error: "Failed to delete student" });
//     }

//     res.json({ message: "✅ Student deleted successfully" });
//   } catch (error) {
//     console.error("❌ Delete student error:", error);
//     res.status(500).json({ error: "Failed to delete student" });
//   } finally {
//     if (client) await client.close();
//   }
// });

// // =========================
// // Start Server
// // =========================
// const PORT = process.env.PORT || 5001;

// initDB()
//   .then(() => {
//     app.listen(PORT, () => {
//       console.log(`🧑‍🎓 Student Service running on port ${PORT}`);
//     });
//   })
//   .catch(error => {
//     console.error("❌ Failed to initialize database:", error);
//     process.exit(1);
//   });