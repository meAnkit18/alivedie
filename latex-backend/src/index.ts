// src/index.ts
import express, { Request, Response } from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { exec } from "child_process";
import { v4 as uuidv4 } from "uuid";

const app = express();

app.use(cors());
app.use(express.json({ limit: "5mb" }));

// Health check
app.get("/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
});

interface CompileRequestBody {
    tex?: string;
}

app.post("/compile", (req: Request<{}, {}, CompileRequestBody>, res: Response) => {
    const tex = req.body.tex;

    if (!tex) {
        return res.status(400).json({ error: "Missing 'tex' in request body" });
    }

    // 1. create temp dir in /tmp
    const id = uuidv4();
    const dir = path.join("/tmp", id);
    fs.mkdirSync(dir, { recursive: true });

    const texFile = path.join(dir, "main.tex");
    fs.writeFileSync(texFile, tex, "utf-8");

    // 2. tectonic command
    const cmd = `tectonic -o ${dir} ${texFile}`;

    exec(cmd, { timeout: 20000 }, (err, stdout, stderr) => {
        const log = stdout + "\n" + stderr;

        if (err) {
            console.error("Compile error:", err.message);
            console.error(log);
            // don’t crash; just send error
            return res.status(500).json({ error: "Compilation failed", log });
        }

        const pdfPath = path.join(dir, "main.pdf");
        if (!fs.existsSync(pdfPath)) {
            console.error("PDF not generated");
            return res.status(500).json({ error: "PDF not generated", log });
        }

        const pdfBuffer = fs.readFileSync(pdfPath);
        const pdfBase64 = pdfBuffer.toString("base64");

        // cleanup
        try {
            fs.rmSync(dir, { recursive: true, force: true });
        } catch {
            // ignore cleanup failures
        }

        return res.json({ pdf: pdfBase64, log });
    });
});

const PORT = process.env.PORT || 8080;

app.listen(PORT, () => {
    console.log(`LaTeX compiler backend running on port ${PORT}`);
});
