#!/bin/bash
# cuts the workshop film for the site from the banner's real footage
set -e; cd "$(dirname "$0")"; O="$PWD/site"; mkdir -p "$O"; cd "../P24 Woodsmen/banner/clips"
IN=(); F=""; C=""; n=0
for f in 02 04 03 06 07 08 09 10; do IN+=(-i $f.mp4); F="${F}[${n}:v]fps=25,scale=1600:900:flags=lanczos,setsar=1,settb=AVTB[v${n}];"; C="${C}[v${n}]"; n=$((n+1)); done
ffmpeg -v error -y "${IN[@]}" -filter_complex "${F}${C}concat=n=8:v=1[o]" -map "[o]" -an -c:v libx264 -preset slow -crf 25 -pix_fmt yuv420p -movflags +faststart "$O/workshop.mp4"
ffmpeg -v error -y -ss 6.2 -i "$O/workshop.mp4" -frames:v 1 -q:v 4 "$O/workshop.jpg"
