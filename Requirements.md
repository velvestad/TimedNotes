# Timed Notes - Requirements
Document describing what the rquired functionality of the Obsidian plugin. The plugin is intended to be used for notetaking during casework, and to track time spent on the task.

## Requirements
1. Add a button to the sidebar that adds a new note.
2. When a new note is added, the tilte should be the time the note is created: "HHMM"
3. At the top of the new note there should be a line displaying the day and date: "DAYOFWEEK - DD:MM:YYYY"
4. All new notes should automatically go into into folders for the current day and week. If no notes are created this current week, add a new folder for this week and put new notes there. If no notes are created this day, create a new folder under the current week for the current day add new notes in this folder.
5. All day-folders should have a file linking to the note files for easy overview. There should be a checkacble checkmark to the right of the links.
6. All week-folders should have a file linking to each day for easy navigation.
7. There should be a master file linking to the week-files.
8. When a new note is added, add a timestamp at the end of the last note so the title will look like this "HH:MM - HH:MM".
9. In the note file, the first header should be the name for the note. This should have the text "NOTENAME" and is meant to be replaced. 
10. The overview file for the day notes should have the name displayed to the right of the note link, before the checkmark.
11. Date and time should be using Norwegian formatting: DDMMYYYY
