import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

/** Android's date dialog alone. */
export function openAndroidDate(initial: Date, onPicked: (date: Date) => void) {
  DateTimePickerAndroid.open({ value: initial, mode: 'date', onValueChange: (_event, picked) => onPicked(picked) });
}

/** Android's time dialog alone. */
export function openAndroidTime(initial: Date, onPicked: (date: Date) => void) {
  DateTimePickerAndroid.open({ value: initial, mode: 'time', onValueChange: (_event, picked) => onPicked(picked) });
}

/** Android has no combined date+time mode: open the date dialog, then chain
 *  into the time dialog on confirm, and merge them into one Date. */
export function openAndroidDateTime(initial: Date, onPicked: (date: Date) => void) {
  openAndroidDate(initial, (pickedDate) => {
    openAndroidTime(initial, (pickedTime) => {
      const combined = new Date(pickedDate);
      combined.setHours(pickedTime.getHours(), pickedTime.getMinutes());
      onPicked(combined);
    });
  });
}
