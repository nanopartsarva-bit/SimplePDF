/**========================================================================
 * BAGIAN 1: STATE & UPLOAD LOGIC (DROPZONE)
 *========================================================================**/
const fileInput = document.getElementById('fileInput');
const previewContainer = document.getElementById('previewContainer');
const convertBtn = document.getElementById('convertBtn');
const formatSelect = document.getElementById('format');
const fileNameInput = document.getElementById('fileName');
const dropOverlay = document.getElementById('dropOverlay');
const qualitySlider = document.getElementById('qualitySlider');
const qualityValueDisplay = document.getElementById('qualityValue');

let fileState = [];

// Update teks slider kualitas
qualitySlider.addEventListener('input', (e) => {
    qualityValueDisplay.textContent = `${Math.round(e.target.value * 100)}%`;
});

// Event Listener Upload Tombol Manual
fileInput.addEventListener('change', handleFiles);

// Event Listener Upload Drag & Drop Global Layar
window.addEventListener('dragenter', (e) => { e.preventDefault(); dropOverlay.classList.add('active'); });
dropOverlay.addEventListener('dragover', (e) => e.preventDefault());
dropOverlay.addEventListener('dragleave', () => dropOverlay.classList.remove('active'));
dropOverlay.addEventListener('drop', (e) => {
    e.preventDefault();
    dropOverlay.classList.remove('active');
    handleFiles({ target: { files: e.dataTransfer.files } });
});

function handleFiles(e) {
    const newFiles = Array.from(e.target.files).filter(file => file.type.startsWith('image/'));
    fileState.push(...newFiles);
    if(fileInput) fileInput.value = ''; 
    renderPreview();
}

/**========================================================================
 * BAGIAN 2: RENDER & DRAG-AND-DROP REORDER (PENGURUTAN)
 *========================================================================**/
let dragStartIndex;

function renderPreview() {
    previewContainer.innerHTML = ''; 
    fileState.forEach((file, index) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const div = document.createElement('div');
            div.className = 'preview-item card-style';
            div.draggable = true;
            div.dataset.index = index;
            div.innerHTML = `
                <img src="${e.target.result}" alt="Preview">
                <button class="remove-btn" onclick="removeFile(${index})">✕</button>
            `;
            
            // Event Listeners untuk Reorder
            div.addEventListener('dragstart', dragStart);
            div.addEventListener('dragover', dragOver);
            div.addEventListener('drop', dragDrop);
            div.addEventListener('dragenter', dragEnter);
            div.addEventListener('dragleave', dragLeave);
            div.addEventListener('dragend', dragEnd);

            previewContainer.appendChild(div);
        };
        reader.readAsDataURL(file);
    });
}

window.removeFile = function(index) {
    fileState.splice(index, 1);
    renderPreview();
};

// Logika Reorder Array (Komputasional Manipulasi Indeks)
function dragStart() { dragStartIndex = +this.dataset.index; this.classList.add('dragging'); }
function dragEnter(e) { e.preventDefault(); this.classList.add('drag-over'); }
function dragLeave() { this.classList.remove('drag-over'); }
function dragOver(e) { e.preventDefault(); }
function dragDrop() {
    const dragEndIndex = +this.dataset.index;
    // Pindahkan elemen di dalam array
    const itemToMove = fileState.splice(dragStartIndex, 1)[0];
    fileState.splice(dragEndIndex, 0, itemToMove);
    this.classList.remove('drag-over');
    renderPreview();
}
function dragEnd() { this.classList.remove('dragging'); document.querySelectorAll('.preview-item').forEach(item => item.classList.remove('drag-over')); }


/**========================================================================
 * BAGIAN 3: ALGORITMA KONVERSI, ZIP, & KOMPRESI
 *========================================================================**/
convertBtn.addEventListener('click', async () => {
    if (fileState.length === 0) return alert("Belum ada gambar yang diunggah!");
    
    const format = formatSelect.value;
    const baseFileName = fileNameInput.value.trim() !== '' ? fileNameInput.value.trim() : 'hasil-export';
    const quality = parseFloat(qualitySlider.value);
    
    convertBtn.disabled = true;
    const originalBtnText = convertBtn.textContent;

    try {
        if (format === 'pdf') {
            await generatePDF(fileState, baseFileName, quality);
        } else {
            // Jika file > 1, otomatis bungkus pakai ZIP
            if (fileState.length > 1) {
                await generateZIP(fileState, format, baseFileName, quality);
            } else {
                await convertSingleImage(fileState[0], format, baseFileName, quality);
            }
        }
    } catch (error) {
        console.error(error);
        alert("Terjadi kesalahan komputasi memori. Muat ulang halaman.");
    } finally {
        convertBtn.disabled = false;
        convertBtn.textContent = originalBtnText;
    }
});

function updateProgress(text) { convertBtn.textContent = text; }

async function generatePDF(files, baseName, quality) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    const total = files.length;

    for (let i = 0; i < total; i++) {
        updateProgress(`Memproses PDF ${i + 1}/${total}...`);
        await new Promise(r => setTimeout(r, 0)); // Anti-Freeze Yield

        const img = await loadImage(files[i]);
        const pdfWidth = doc.internal.pageSize.getWidth();
        const pdfHeight = doc.internal.pageSize.getHeight();
        const ratio = Math.min(pdfWidth / img.width, pdfHeight / img.height);
        
        const finalWidth = img.width * ratio;
        const finalHeight = img.height * ratio;
        const x = (pdfWidth - finalWidth) / 2;
        const y = (pdfHeight - finalHeight) / 2;

        if (i > 0) doc.addPage();
        
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        
        doc.addImage(canvas.toDataURL('image/jpeg', quality), 'JPEG', x, y, finalWidth, finalHeight);
    }
    doc.save(`${baseName}.pdf`);
}

async function generateZIP(files, format, baseName, quality) {
    const zip = new JSZip();
    const folder = zip.folder(baseName);
    const total = files.length;

    for (let i = 0; i < total; i++) {
        updateProgress(`Mengompresi ${i + 1}/${total}...`);
        await new Promise(r => setTimeout(r, 0));

        const img = await loadImage(files[i]);
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        // Ekstrak Base64 murni tanpa header data:image URI
        const dataUrl = canvas.toDataURL(`image/${format}`, quality);
        const base64Data = dataUrl.split(',')[1]; 
        folder.file(`${baseName}-${i + 1}.${format}`, base64Data, {base64: true});
    }

    updateProgress("Membungkus ZIP...");
    const zipContent = await zip.generateAsync({ type: "blob" });
    const downloadUrl = URL.createObjectURL(zipContent);
    triggerDownload(downloadUrl, `${baseName}.zip`);
}

async function convertSingleImage(file, format, baseName, quality) {
    updateProgress("Memproses Gambar...");
    const img = await loadImage(file);
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);

    const dataUrl = canvas.toDataURL(`image/${format}`, quality);
    triggerDownload(dataUrl, `${baseName}.${format}`);
}

function loadImage(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

function triggerDownload(url, filename) {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000); // Bebaskan memori
}

/**========================================================================
 * BAGIAN 4: ANIMASI LATAR BELAKANG (ATOM)
 *========================================================================**/
const canvas = document.getElementById('bgCanvas');
const ctx = canvas.getContext('2d');
let particlesArray = [];
const colors = ['#d4af37', '#8B4513', '#cbbba8'];

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

class Particle {
    constructor(x, y, dx, dy, size, color) { this.x = x; this.y = y; this.dx = dx; this.dy = dy; this.size = size; this.color = color; }
    draw() { ctx.beginPath(); ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2, false); ctx.fillStyle = this.color; ctx.fill(); }
    update() {
        if (this.x > canvas.width || this.x < 0) this.dx = -this.dx;
        if (this.y > canvas.height || this.y < 0) this.dy = -this.dy;
        this.x += this.dx; this.y += this.dy; this.draw();
    }
}

function initParticles() {
    particlesArray = [];
    let numberOfParticles = (canvas.height * canvas.width) / 9000; 
    for (let i = 0; i < numberOfParticles; i++) {
        let size = (Math.random() * 3) + 1;
        let x = (Math.random() * ((innerWidth - size * 2) - (size * 2)) + size * 2);
        let y = (Math.random() * ((innerHeight - size * 2) - (size * 2)) + size * 2);
        let dx = (Math.random() * 0.5) - 0.25;
        let dy = (Math.random() * 0.5) - 0.25;
        particlesArray.push(new Particle(x, y, dx, dy, size, colors[Math.floor(Math.random() * colors.length)]));
    }
}

function connect() {
    for (let a = 0; a < particlesArray.length; a++) {
        for (let b = a; b < particlesArray.length; b++) {
            let dist = ((particlesArray[a].x - particlesArray[b].x) ** 2) + ((particlesArray[a].y - particlesArray[b].y) ** 2);
            if (dist < (canvas.width/7) * (canvas.height/7)) {
                ctx.strokeStyle = `rgba(203, 187, 168, ${1 - (dist / 20000)})`;
                ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(particlesArray[a].x, particlesArray[a].y); ctx.lineTo(particlesArray[b].x, particlesArray[b].y); ctx.stroke();
            }
        }
    }
}

function animate() { requestAnimationFrame(animate); ctx.clearRect(0, 0, innerWidth, innerHeight); particlesArray.forEach(p => p.update()); connect(); }

window.addEventListener('resize', () => { canvas.width = innerWidth; canvas.height = innerHeight; initParticles(); });
initParticles(); animate();