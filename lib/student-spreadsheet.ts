// This parser runs only when an administrator chooses a workbook; no file is uploaded.
export async function parseStudentWorkbook(buffer:ArrayBuffer){
 if(buffer.byteLength>2*1024*1024)throw new Error('File must be under 2 MB.');
 const spreadsheetModule=await import('exceljs'),Excel=spreadsheetModule.default||spreadsheetModule,book=new Excel.Workbook();
 await book.xlsx.load(buffer);
 const sheet=book.getWorksheet('Students')||book.worksheets[0];
 if(!sheet)throw new Error('The workbook has no Students sheet.');
 if(sheet.actualRowCount>201||sheet.columnCount>20)throw new Error('Use at most 200 students and only the template columns.');
 const cells:string[][]=[];
 sheet.eachRow(r=>{cells.push(Array.from({length:sheet.columnCount},(_,index)=>{const v=r.getCell(index+1).value;
  if(v&&typeof v==='object'){
   if('richText' in v)return v.richText.map(x=>x.text).join('');
   if('hyperlink' in v&&typeof v.text==='string')return v.text;
   throw new Error('Use plain values, not formulas or dates. Format identifiers as Text.');
  }
  return String(v??'').trim();
 }))});
 return cells;
}
