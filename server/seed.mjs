const demoPatients = [
  ['Amelia', 'Rose', 'Hayes', '2017-04-12', 'Active', '101 Example Grove'],
  ['Benjamin', '', 'Brooks', '2018-09-23', 'Onboarding', '202 Sample Lane'],
  ['Charlotte', 'Mae', 'Reed', '2016-02-08', 'Active', '303 Demo Circle'],
  ['Elias', '', 'Morgan', '2019-11-16', 'Inquiry', '404 Example Drive'],
  ['Isla', 'June', 'Bennett', '2018-01-30', 'Active', '505 Sample Way'],
  ['Leo', '', 'Foster', '2017-07-19', 'Churned', '606 Demo Avenue'],
  ['Maya', 'Skye', 'Patel', '2020-03-04', 'Onboarding', '707 Example Court'],
  ['Noah', '', 'Rivera', '2019-06-27', 'Inquiry', '808 Sample Place'],
];

export function seedPatients(insert) {
  for (const [firstName, middleName, lastName, dateOfBirth, status, street] of demoPatients) {
    insert({ firstName, middleName, lastName, dateOfBirth, status, address: street + '\nDemo City, CA 00000' });
  }
}
