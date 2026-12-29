"""Generate the printer-friendly Scoutleaf walkthrough and field sheet."""
from pathlib import Path
from io import BytesIO
from fontTools.ttLib import TTFont as WebFont
from fontTools.varLib.instancer import instantiateVariableFont
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.graphics import renderPDF
from svglib.svglib import svg2rlg
import re

root = Path(__file__).resolve().parent.parent
out = root / "output/pdf"
out.mkdir(exist_ok=True, parents=True)
for name, file, weight in [('Text','sans',410),('Medium','sans',620),('Title','serif',None),('Pencil','pencil',None)]:
    font = WebFont(root/'assets'/f'{file}.woff2')
    if weight:
        font = instantiateVariableFont(font,{'wght':weight})
    font.flavor = None
    f = BytesIO()
    font.save(f)
    f.seek(0)
    pdfmetrics.registerFont(TTFont(name,f))

c = canvas.Canvas(str(out/'Scoutleaf-field-guide.pdf'),pagesize=(612,792), pageCompression=1)
c.setAuthor('Scoutleaf')
c.setTitle('Scoutleaf | Try the demo and compare two cards')
ink = '#19251f'
green = '#3c5b42'
soft = '#48584f'
rule = '#b9c3b6'
rust = '#8b481f'
paper = '#f5f5e9'

def text(x,y,s,font='Text',size=11,color=ink,right=False):
    c.setFillColor(HexColor(color))
    c.setFont(font,size)
    if right:
        c.drawRightString(x,792-y,s)
    else:
        c.drawString(x,792-y,s)

def line(y,x=45,stop=567,col=rule,dashed=False):
    c.setStrokeColor(HexColor(col))
    c.setLineWidth(.62)
    c.setDash([2,3] if dashed else [])
    c.line(x,792-y,stop,792-y)
    c.setDash([])

def para(x,y,s,width=505,font='Text',size=11.5,leading=16,color=soft):
    row=''
    for word in s.split():
        test=(row+' '+word).strip()
        if row and pdfmetrics.stringWidth(test,font,size)>width:
            text(x,y,row,font,size,color)
            y+=leading
            row=word
        else:
            row=test
    text(x,y,row,font,size,color)
    return y

def sketch(which,x,y,width):
    if which=='brand':
        svg = re.search(r'<svg.+?</svg>',(root/'src/brand.html').read_text()).group(0)
        svg = svg.replace('currentColor',green).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ')
    else:
        svg = (root/f'assets/{which}.svg').read_text()
    drawing = svg2rlg(BytesIO(svg.encode()))
    k = width/drawing.width
    c.saveState()
    c.translate(x,792-y-k*drawing.height)
    c.scale(k,k)
    renderPDF.draw(drawing,c,0,0)
    c.restoreState()

def page(n,title):
    sketch('brand',45,32,21)
    text(73,52,'Scoutleaf','Title',24)
    text(566,50,title,'Text',10,soft,True)
    line(65)
    line(743)
    text(45,761,'Whitefly field notebook  /  Scoutleaf','Text',9.5,soft)
    text(567,761,f'{n}   /   3','Text',9.5,soft,True)

def section(n,y,label,s):
    text(45,y,str(n).zfill(2),'Pencil',20,rust)
    text(86,y,label,'Medium',13)
    last=para(86,y+20,s,472)
    assert last<=y+54, (n,last-y)

def note(x,y,s,size=19):
    c.saveState()
    c.translate(x,792-y)
    c.rotate(2.6)
    text(0,792,s,'Pencil',size,rust)
    c.restoreState()

def ref(x,y,label,link):
    text(x,y,label,'Text',9.3,green)
    w=pdfmetrics.stringWidth(label,'Text',9.3)
    line(y+2,x,x+w,green)
    c.linkURL(link,(x,792-y-3,x+w,792-y+10),relative=0,thickness=0)

page(1,'A one-minute demo')
text(45,122,'Was the spray worth it?','Title',43)
para(46,156,'Show a grower how one photo, a prior count and a leaf check can help put a spray bill in context.',339,'Text',14,19)
sketch('trap',405,81,166)
line(215)
section(1,247,'Start with the included card.',
    'Open Scoutleaf.html in a browser. Select Try the demo. The photo is real. Its earlier count, spray bill and crop observations are fictional. No trap, pesticide, login or internet connection is needed.')
section(2,327,'Check the circles.',
    'Zoom in. Tap to add a missed whitefly or remove a stray mark. Try Undo, then Confirm count. With 19 confirmed, the two seven-day cards tell this story.')
c.setFillColor(HexColor(paper))
c.rect(45,792-496,522,101,fill=1,stroke=0)
for x,label,value,detail in [(60,'Earlier card','38 adults','5.43 per day'),(225,'After the spray','19 adults','2.71 per day'),(401,'Daily catch','50% fewer','Fewer on leaves too')]:
    text(x,419,label,'Medium',10.5,soft)
    text(x,455,value,'Title',31,ink)
    text(x,479,detail,'Text',10.5,green)
section(3,528,'Put a number on break-even.',
    'A C$84 spray needs 21 extra saleable plants at C$4 margin each to pay for itself. Enter 15 in the what-if field to see a C$24 shortfall. Enter 30 to see C$36 above break-even. These are scenarios. The photo cannot measure plants saved.')
section(4,619,'Show why the leaf check matters.',
    'Choose Update next to On the leaves, then More. The catch still fell, yet the two checks disagree. Select Save review to keep a picture of the result. Exit demo clears the practice run and leaves your journal alone.')
line(694,dashed=True)
note(47,726,'Try a live phone photo on the next page.',18)
c.showPage()

page(2,'Practice photo')
text(45,114,'Try the camera.','Title',42)
note(332,109,'House 3 / B4    16 Sep 2026')
para(45,143,'Print this page in color or put it on a second screen. Frame the whole picture below. Keep your camera square to the card. Reflections, printing and screen pixels can change the suggestions.',520)
c.drawImage(str(root/'assets/card.jpg'),45,792-534,522,348,preserveAspectRatio=True)
ref(45,551,'Yellow sticky trap dataset, CC0', 'https://github.com/md-121/yellow-sticky-traps-dataset')
text(567,551,'Deserno and Briassouli, based on Nieuwenhuizen et al.','Text',9.3,soft,True)
text(45,587,'1   Connect your phone.','Medium',12.8)
para(45,607,'Unzip the kit. Put both devices on the same trusted Wi-Fi. On a Mac with Node.js 22 or later, open Phone demo.command in the source folder. Press Return, then scan the QR code. Leave Terminal open while you present.',519)
text(45,670,'2   Use the fictional history.','Medium',12.8)
para(45,690,'Choose Try the demo, Change photo, then Take a photo. If the card looks small, tap Crop to card, fit the corners around it and rescan. For a repeatable run, choose Use sample photo. Press Control-C on the Mac to stop sharing.',521)
c.showPage()

page(3,'Reusable field sheet')
text(45,117,'Two cards, one location.','Title',40)
sketch('leaf',431,72,125)
para(45,149,'For a real check, bring two matching yellow sticky cards, a phone, a marker and the grower’s existing spray record.',360)
def blank(y,x,w,label):
    text(x,y,label,'Text',10.4,soft)
    line(y+3,x+pdfmetrics.stringWidth(label,'Text',10.4)+7,x+w)
blank(214,45,249,'Trap location')
blank(214,315,252,'Crop and bench')
blank(251,45,249,'Card size and side')
blank(251,315,252,'Plants checked')
line(280)
text(45,310,'Before','Title',26)
text(151,310,'Record when this card went up and came down.','Text',11,soft)
blank(341,45,155,'Hung')
blank(341,220,155,'Collected')
blank(341,395,172,'Adults')
text(45,380,'Spray','Title',26)
text(151,380,'Use a past application. A demo never requires spraying.','Text',11,soft)
blank(411,45,155,'Date')
blank(411,220,155,'Log ID')
blank(411,395,172,'Total C$')
text(45,451,'After','Title',26)
text(151,451,'Hang a fresh card in the same spot. Photograph it at collection.','Text',11,soft)
blank(482,45,155,'Hung')
blank(482,220,155,'Collected')
blank(482,395,172,'Adults')
line(507)
text(45,536,'Whiteflies on the same plants','Medium',12.5)
note(435,535,'Circle one',17)
text(45,561,'Fewer                    About the same                    More                    Unsure                    Not checked','Text',11.7,green)
blank(591,45,522,'Other changes')
line(623)
para(45,648,'In Scoutleaf, take a photo. Confirm the count, enter the dates and select Compare with a spray. Add an earlier card if needed. Include labor and materials in the cost. Choose Save review for an image. Open Backup in the journal to keep a copy of your records.',520,'Text',11,15)
para(45,705,'Adult catches alone cannot establish spray effectiveness, financial return or a need to spray.',520,'Text',10,13,soft)
ref(45,723,'UC IPM  /  Monitoring with Sticky Traps','https://ipm.ucanr.edu/agriculture/floriculture-and-ornamental-nurseries/monitoring-with-sticky-traps/')
c.showPage()
c.save()
