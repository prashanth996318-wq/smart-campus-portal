const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');

const formatPdfDate = (d) => {
  if (!d) return 'N/A';
  try {
    return new Date(d).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return String(d).slice(0, 10);
  }
};

const generateQrDataUrl = async (text) => {
  return QRCode.toDataURL(text, {
    width: 240,
    margin: 1,
    color: { dark: '#060d20', light: '#ffffff' },
  });
};

const generateStudentIdPdfBuffer = async (identity, verifyUrl) => {
  const qrDataUrl = await generateQrDataUrl(verifyUrl);
  const snap = identity.snapshot;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: [420, 265], margin: 18 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Background & Border
    doc.rect(0, 0, 420, 265).fill('#071026');
    doc.rect(8, 8, 404, 249).lineWidth(1.5).stroke('#22d3ee');

    // Header
    doc.fillColor('#22d3ee').font('Helvetica-Bold').fontSize(12).text(snap.institutionName, 20, 18, {
      width: 290,
    });
    doc.fillColor('#94a3b8').font('Helvetica').fontSize(8).text('OFFICIAL DIGITAL STUDENT IDENTITY CARD', 20, 34);
    if (snap.isDemo) {
      doc.fillColor('#f59e0b').font('Helvetica-Bold').fontSize(8).text('DEMO / SAMPLE', 330, 18, {
        width: 72,
        align: 'right',
      });
    }

    doc.moveTo(20, 48).lineTo(400, 48).lineWidth(0.5).stroke('#1e293b');

    // Student Details
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(14).text(snap.studentName, 20, 58, {
      width: 265,
    });
    doc.fillColor('#38bdf8').font('Helvetica-Bold').fontSize(9.5).text(`Reg No: ${snap.registrationNo}`, 20, 82);
    doc.fillColor('#cbd5e1').font('Helvetica').fontSize(9);
    doc.text(`Department: ${snap.departmentName} (${snap.departmentCode})`, 20, 98, { width: 265 });
    doc.text(`Programme: ${snap.programme}  |  Sem ${snap.semester} (${snap.section})`, 20, 114, { width: 265 });
    doc.text(`Academic Year: ${snap.academicYear}`, 20, 130);
    doc.text(`Card ID: ${identity.cardNumber}  (v${identity.version})`, 20, 146);
    doc.text(`Issued: ${formatPdfDate(identity.issuedAt)}   |   Expires: ${formatPdfDate(identity.expiresAt)}`, 20, 162);

    const statusColor = identity.status === 'active' ? '#34d399' : '#f43f5e';
    doc.fillColor(statusColor).font('Helvetica-Bold').fontSize(9).text(`STATUS: ${identity.status.toUpperCase()}`, 20, 182);

    // QR Code Box
    doc.rect(300, 62, 96, 96).fill('#ffffff');
    doc.image(qrDataUrl, 304, 66, { width: 88, height: 88 });
    doc.fillColor('#94a3b8').font('Helvetica').fontSize(7).text('Scan to verify authenticity', 295, 164, {
      width: 106,
      align: 'center',
    });

    // Footer
    doc.moveTo(20, 212).lineTo(400, 212).lineWidth(0.5).stroke('#1e293b');
    doc.fillColor('#94a3b8').font('Helvetica').fontSize(7).text(`Verify: ${verifyUrl}`, 20, 222, {
      width: 380,
    });
    doc.fillColor('#64748b').fontSize(6.5).text(
      'This digital credential reflects the live database status at verification time.',
      20,
      236,
      { width: 380 }
    );

    doc.end();
  });
};

const generateCertificatePdfBuffer = async (cert, verifyUrl) => {
  const qrDataUrl = await generateQrDataUrl(verifyUrl);
  const snap = cert.snapshot;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 40 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const W = doc.page.width;
    const H = doc.page.height;

    // Background & Double Border
    doc.rect(0, 0, W, H).fill('#071026');
    doc.rect(20, 20, W - 40, H - 40).lineWidth(2).stroke('#22d3ee');
    doc.rect(28, 28, W - 56, H - 56).lineWidth(0.75).stroke('#818cf8');

    // Institution Header
    doc.fillColor('#22d3ee').font('Helvetica-Bold').fontSize(15).text(snap.institutionName, 50, 52, {
      width: W - 100,
      align: 'center',
    });

    if (snap.isDemo) {
      doc.fillColor('#f59e0b').font('Helvetica-Bold').fontSize(10).text('DEMO / SAMPLE CERTIFICATE', 50, 76, {
        width: W - 100,
        align: 'center',
      });
    }

    // Title
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(26).text(snap.title, 60, 112, {
      width: W - 120,
      align: 'center',
    });

    doc.fillColor('#94a3b8').font('Helvetica').fontSize(11).text(
      `Category: ${String(snap.category).replace('_', ' ').toUpperCase()}`,
      60,
      152,
      { width: W - 120, align: 'center' }
    );

    // Recipient
    doc.fillColor('#cbd5e1').font('Helvetica').fontSize(13).text('This is to certify that', 60, 192, {
      width: W - 120,
      align: 'center',
    });

    doc.fillColor('#38bdf8').font('Helvetica-Bold').fontSize(24).text(snap.recipientName, 60, 218, {
      width: W - 120,
      align: 'center',
    });

    doc.fillColor('#94a3b8').font('Helvetica').fontSize(11).text(
      `Registration No: ${snap.registrationNo}   •   Department: ${snap.departmentName}`,
      60,
      254,
      { width: W - 120, align: 'center' }
    );

    // Approved Description
    doc.fillColor('#e2e8f0').font('Helvetica').fontSize(13).text(snap.description, 90, 292, {
      width: W - 180,
      align: 'center',
      lineGap: 5,
    });

    // Bottom Metadata + Signatory + QR
    const footerY = H - 155;
    doc.fillColor('#cbd5e1').font('Helvetica').fontSize(10);
    doc.text(`Certificate No: ${cert.certificateNumber}`, 55, footerY);
    doc.text(`Issued On: ${formatPdfDate(cert.issuedAt)}`, 55, footerY + 18);
    if (cert.expiresAt) {
      doc.text(`Valid Until: ${formatPdfDate(cert.expiresAt)}`, 55, footerY + 36);
    }
    doc.fillColor(cert.status === 'valid' ? '#34d399' : '#f43f5e')
      .font('Helvetica-Bold')
      .text(`Status: ${cert.status.toUpperCase()}`, 55, footerY + 56);

    if (snap.signatoryName) {
      doc.moveTo(W / 2 - 100, footerY + 36).lineTo(W / 2 + 100, footerY + 36).lineWidth(0.75).stroke('#475569');
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(10).text(snap.signatoryName, W / 2 - 130, footerY + 42, {
        width: 260,
        align: 'center',
      });
      doc.fillColor('#94a3b8').font('Helvetica').fontSize(8.5).text(snap.signatoryTitle, W / 2 - 130, footerY + 56, {
        width: 260,
        align: 'center',
      });
    }

    // QR Code
    doc.rect(W - 155, footerY - 10, 96, 96).fill('#ffffff');
    doc.image(qrDataUrl, W - 151, footerY - 6, { width: 88, height: 88 });
    doc.fillColor('#94a3b8').font('Helvetica').fontSize(7.5).text('Scan QR to Verify', W - 165, footerY + 92, {
      width: 116,
      align: 'center',
    });

    doc.end();
  });
};

module.exports = {
  generateStudentIdPdfBuffer,
  generateCertificatePdfBuffer,
};
